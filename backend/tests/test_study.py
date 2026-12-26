"""Synthetic protocol regressions; no human participation is implied."""

import csv
import io
from concurrent.futures import ThreadPoolExecutor
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app
from app.study import COHORT, tasks_for
from tests.test_api import TEST_PASSWORD, make_client, sign_in
from tests.test_pilot import finish, mark, start


@pytest.fixture
def client(tmp_path):
    return make_client(tmp_path)


def body(code, task, **kwargs):
    return {"learner": code, "source": "participant", "consent_confirmed": True, "lang": "en",
            **task.model_dump(exclude={"stage"}), **kwargs}


def next_attempt(client, code):
    plan = client.get(f"/attempts/plan/{code}").json()
    task = plan["next_task"]
    response = client.post("/attempts", json={"learner": code, "source": "participant",
                           "consent_confirmed": True, **{k: v for k, v in task.items() if k != "stage"}})
    assert response.status_code == 201, response.text
    assert response.json()["stage"] == task["stage"]
    return response.json()


def test_counterbalanced_schedule():
    odd = tasks_for("L1")
    even = tasks_for("L2")
    assert [t.stage for t in odd] == ["baseline", "assisted", "transfer"]
    assert [t.stage for t in even] == ["assisted", "baseline", "transfer"]
    assert [t.lesson_id for t in odd] == [t.lesson_id for t in even]
    assert len({t.lesson_id for t in odd}) == 3
    assert odd[-1].coaching is False


def test_rehearsals_never_count_as_participant_evidence(client):
    mark(client, finish(client, start(client, learner="L1", coaching=False)))
    summary = client.get("/attempts/summary").json()
    assert summary["evidence"]["enrolled"] == 0
    assert summary["evidence"]["target_status"] == "pending"
    assert summary["final_task_met"] == 0
    assert client.get("/attempts/summary?source=rehearsal").json()["final_task_met"] == 1
    assert client.get("/attempts/plan/L1").json()["completed"] == 0


@pytest.mark.parametrize("code,consent,task_index", [("L0", True, 0), ("L1", False, 0), ("L1", True, 2)])
def test_wrong_code_consent_or_order_refused(client, code, consent, task_index):
    response = client.post("/attempts", json=body(code, tasks_for("L1")[task_index], consent_confirmed=consent))
    assert response.status_code in (400, 409)
    assert client.get("/attempts").json() == []


def test_plan_requires_teacher_and_participant_cannot_use_live_tutor(tmp_path):
    app = create_app(Settings(data_dir=tmp_path, teacher_password=TEST_PASSWORD))
    assert TestClient(app).get("/attempts/plan/L1").status_code == 401
    # Build offline tutor but declare live mode, without requesting a network model.
    from app.tutor import make_tutor
    live = create_app(Settings(data_dir=tmp_path / "live", teacher_password=TEST_PASSWORD, tutor="gemini"),
                      tutor=make_tutor("offline", "", "", ""))
    teacher = sign_in(TestClient(live))
    assert teacher.post("/attempts", json=body("L1", tasks_for("L1")[0])).status_code == 409


def test_concurrent_duplicate_task_cannot_be_started(client):
    request = body("L1", tasks_for("L1")[0])
    with ThreadPoolExecutor(max_workers=2) as executor:
        results = list(executor.map(lambda _: client.post("/attempts", json=request).status_code, range(2)))
    assert sorted(results) == [201, 409]
    assert client.get("/attempts/plan/l1").json()["active"]
    assert client.get("/attempts/plan/L1").json()["next_task"] is None


def test_complete_cohort_and_paired_metrics(client):
    # These are synthetic test records in an isolated temporary database.
    for code in COHORT:
        for _ in range(3):
            attempt = next_attempt(client, code)
            assert client.post(f"/attempts/{attempt['id']}/finish", json={"final_answer": ""}).status_code == 400
            done = finish(client, attempt)
            mark(client, done, right=not (attempt["stage"] == "transfer" and code == "L5"))
        assert client.get(f"/attempts/plan/{code}").json()["next_task"] is None
        assert client.post("/attempts", json=body(code, tasks_for(code)[2])).status_code == 409
    e = client.get("/attempts/summary").json()["evidence"]
    assert e["enrolled"] == 5 and e["completed"] == e["marked"] == 15
    assert e["paired_marked"] == e["paired_baseline_correct"] == e["paired_assisted_correct"] == 5
    assert e["transfer_met"] == 4 and e["transfer_assessed"] == 5
    assert e["target_status"] == "met"
    # Clear a baseline mark: incomplete evidence must no longer be called met.
    a = next(a for a in client.get("/attempts").json() if a["stage"] == "baseline")
    client.put(f"/attempts/{a['id']}/mark", json={})
    assert client.get("/attempts/summary").json()["evidence"]["target_status"] == "pending"


def test_below_target_is_not_met(client):
    for code in COHORT:
        for _ in range(3):
            a = next_attempt(client, code)
            mark(client, finish(client, a), right=code in ("L1", "L2", "L3"))
    assert client.get("/attempts/summary").json()["evidence"]["target_status"] == "not_met"


def test_partial_study_even_four_successes_is_pending(client):
    for code in COHORT[:4]:
        for _ in range(3):
            mark(client, finish(client, next_attempt(client, code)))
    e = client.get("/attempts/summary").json()["evidence"]
    assert e["transfer_met"] == 4 and e["target_status"] == "pending"


def test_batch_replay_is_idempotent_and_finish_is_once(client):
    a = next_attempt(client, "L1")
    url = f"/attempts/{a['id']}"
    batch = {"batch_id": str(uuid4()), "events": [{"t": 10, "kind": "play"}]}
    assert client.post(url + "/events", json=batch).status_code == 200
    assert client.post(url + "/events", json=batch).status_code == 200
    assert len(client.get(url + "/events").json()) == 1
    assert finish(client, a)["controls"] == 1
    assert client.post(url + "/finish", json={"final_answer": "changed"}).status_code == 409


def test_export_and_withdraw_keep_sources_separate(client):
    rehearsal = start(client, learner="L1")
    a = next_attempt(client, "L1")
    finish(client, a)
    b = next_attempt(client, "L1")
    rows = list(csv.DictReader(io.StringIO(client.get("/attempts/export.csv?source=participant").text)))
    assert len(rows) == 2
    assert all(r["source"] == "participant" and r["protocol"] == "motion-stop-v1" for r in rows)
    assert {r["stage"] for r in rows} == {"baseline", "assisted"}
    assert client.delete(f"/attempts/{b['id']}").status_code == 204
    assert [a["id"] for a in client.get("/attempts").json()] == [rehearsal["id"]]


def test_finish_retry_returns_original_without_duplicate_event(client):
    a = next_attempt(client, "L1")
    url = f"/attempts/{a['id']}/finish"
    first = client.post(url, json={"final_answer": "No response"})
    again = client.post(url, json={"final_answer": "No response"})
    assert first.status_code == again.status_code == 200
    assert first.json() == again.json()
    assert [e["kind"] for e in client.get(f"/attempts/{a['id']}/events").json()] == ["final"]


def test_existing_attempt_table_is_migrated_as_rehearsal(tmp_path):
    import sqlite3
    from app.pilot import PilotStore, SCHEMA
    db = tmp_path / "old.db"
    with sqlite3.connect(db) as conn:
        conn.executescript(SCHEMA)
        conn.execute("INSERT INTO attempts (id, learner, lesson_id, lesson_title, condition, coaching, lang, started_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
                     ("a" * 32, "L1", "bus-a", "Bus A", "drishti", 0, "en", "2026-12-26T12:00:00+00:00"))
    from datetime import datetime, timezone
    store = PilotStore(db, clock=lambda: datetime(2026, 12, 27, tzinfo=timezone.utc))
    a = store.list()[0]
    assert a.source == "rehearsal" and a.stage == "free" and not a.consent_confirmed
    assert a.lesson_revision is None


def test_finish_retry_never_reveals_teacher_private_mark(client):
    a = next_attempt(client, "L1")
    done = finish(client, a)
    mark(client, done, note="Private teacher observation")
    retry = finish(client, a)
    assert retry["right_answer"] is None and retry["two_readings"] is None and retry["note"] == ""
    assert client.get("/attempts").json()[0]["note"] == "Private teacher observation"


def test_participant_event_requires_id(client):
    a = next_attempt(client, "L1")
    assert client.post(f"/attempts/{a['id']}/events", json={"events": []}).status_code == 400
