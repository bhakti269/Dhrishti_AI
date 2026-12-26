"""Pilot logging: attempts, events, coaching off, teacher marks, summary, deletion."""

import csv
import io
from datetime import datetime, timedelta, timezone

import pytest

from app.pilot import AttemptStart, Event, Mark, PilotStore, summarize
from tests.test_api import make_client


@pytest.fixture
def client(tmp_path):
    return make_client(tmp_path)


def start(client, learner="L3", lesson="bus-a", condition="drishti", coaching=True):
    reply = client.post(
        "/attempts",
        json={"learner": learner, "lesson_id": lesson, "condition": condition, "coaching": coaching, "lang": "en"},
    )
    assert reply.status_code == 201, reply.text
    return reply.json()


def finish(client, attempt, answer="It stopped from 4 to 7 minutes: 2 km at both."):
    reply = client.post(f"/attempts/{attempt['id']}/finish", json={"final_answer": answer})
    assert reply.status_code == 200, reply.text
    return reply.json()


def mark(client, attempt, right=True, two=True, note=""):
    reply = client.put(
        f"/attempts/{attempt['id']}/mark", json={"right_answer": right, "two_readings": two, "note": note}
    )
    assert reply.status_code == 200, reply.text
    return reply.json()


# ----- Starting -----


def test_attempt_starts_with_a_code_and_the_graph_title(client):
    attempt = start(client)
    assert attempt["learner"] == "L3"
    assert attempt["lesson_title"] == "Distance-time graph of bus A"
    assert attempt["ended_at"] is None and attempt["seconds"] is None


@pytest.mark.parametrize("learner", ["Ravi", "", "L3; DROP TABLE", "x" * 21])
def test_names_and_odd_codes_are_refused(client, learner):
    body = {"learner": learner, "lesson_id": "bus-a", "condition": "drishti"}
    assert client.post("/attempts", json=body).status_code == 422


def test_learner_code_with_spaces_is_fine(client):
    assert start(client, learner=" Learner 3 ")["learner"] == "Learner 3"


def test_only_samples_and_locked_graphs(client):
    body = {"learner": "L1", "lesson_id": "nope", "condition": "drishti"}
    assert client.post("/attempts", json=body).status_code == 404


def test_table_condition_never_has_coaching(client):
    assert start(client, condition="table", coaching=True)["coaching"] is False


# ----- Logging -----


def test_controls_are_logged_and_counted(client):
    attempt = start(client)
    events = [{"t": 100, "kind": "play"}, {"t": 900, "kind": "step", "detail": "3"}, {"t": 1500, "kind": "replay"}]
    assert client.post(f"/attempts/{attempt['id']}/events", json={"events": events}).json() == {"logged": 3}
    logged = client.get(f"/attempts/{attempt['id']}/events").json()
    assert [(e["kind"], e["detail"]) for e in logged] == [("play", ""), ("step", "3"), ("replay", "")]
    assert finish(client, attempt)["controls"] == 3


@pytest.mark.parametrize(
    "event",
    [{"t": 1, "kind": "answer"}, {"t": -1, "kind": "play"}, {"t": 1, "kind": "play", "detail": "x" * 41}],
)
def test_odd_events_are_refused(client, event):
    # Answers and tutor replies are logged by the backend, never sent by the page.
    attempt = start(client)
    assert client.post(f"/attempts/{attempt['id']}/events", json={"events": [event]}).status_code == 422


def test_tutor_turns_are_logged_by_the_backend(client):
    attempt = start(client)
    body = {"lesson_id": "bus-a", "attempt_id": attempt["id"], "level": 0}
    client.post("/tutor/turn", json=body | {"answer": "steady speed"})
    client.post("/tutor/turn", json=body | {"answer": "", "level": 1})
    done = finish(client, attempt)
    assert done["answers"] == 1 and done["hints"] == 2
    kinds = [e["kind"] for e in client.get(f"/attempts/{attempt['id']}/events").json()]
    assert kinds == ["answer", "tutor", "hint", "tutor", "final"]


def test_a_direct_question_is_logged_but_is_not_an_answer(client):
    attempt = start(client)
    body = {"lesson_id": "bus-a", "attempt_id": attempt["id"], "level": 0}
    client.post("/tutor/turn", json=body | {"answer": "How do I play the graph?"})
    done = finish(client, attempt)
    assert done["answers"] == 0 and done["hints"] == 0
    kinds = [e["kind"] for e in client.get(f"/attempts/{attempt['id']}/events").json()]
    assert kinds == ["question", "tutor", "final"]


def test_no_tutor_when_coaching_is_off(client):
    for attempt in (start(client, coaching=False), start(client, condition="table")):
        body = {"lesson_id": "bus-a", "attempt_id": attempt["id"], "answer": "help"}
        assert client.post("/tutor/turn", json=body).status_code == 409


def test_tutor_refuses_another_graph_or_a_finished_attempt(client):
    attempt = start(client)
    other = {"lesson_id": "bus-b", "attempt_id": attempt["id"], "answer": "x"}
    assert client.post("/tutor/turn", json=other).status_code == 409
    finish(client, attempt)
    same = {"lesson_id": "bus-a", "attempt_id": attempt["id"], "answer": "x"}
    assert client.post("/tutor/turn", json=same).status_code == 409
    assert client.post(f"/attempts/{attempt['id']}/events", json={"events": []}).status_code == 409
    assert client.post(f"/attempts/{attempt['id']}/finish", json={}).status_code == 409


def test_tutor_without_an_attempt_logs_nothing(client):
    assert client.post("/tutor/turn", json={"lesson_id": "bus-a", "answer": "x"}).status_code == 200
    assert client.get("/attempts").json() == []


# ----- Marking and results -----


def test_teacher_can_mark_only_finished_attempts(client):
    attempt = start(client)
    assert client.put(f"/attempts/{attempt['id']}/mark", json={"right_answer": True}).status_code == 409
    finish(client, attempt)
    marked = mark(client, attempt, right=True, two=False, note="confused the click with a reading")
    assert (marked["right_answer"], marked["two_readings"]) == (True, False)
    assert marked["note"] == "confused the click with a reading"


def test_summary_counts_the_pilot_target(client):
    # Final task (coaching off): L1 and L2 meet the target, L3 names the stop without readings.
    for learner, two in (("L1", True), ("L2", True), ("L3", False)):
        mark(client, finish(client, start(client, learner=learner, coaching=False)), two=two)
    # The two compared conditions.
    mark(client, finish(client, start(client, learner="L1", condition="table")), right=False, two=False)
    mark(client, finish(client, start(client, learner="L1")))
    start(client, learner="L2")  # not finished yet

    summary = client.get("/attempts/summary?source=rehearsal").json()
    assert summary["final_task_learners"] == 3
    assert summary["final_task_met"] == 2
    assert summary["table"] | {"median_seconds": None} == {
        "attempts": 1, "finished": 1, "marked": 1, "correct": 0, "median_seconds": None, "mean_hints": 0,
    }
    assert summary["drishti"]["attempts"] == 2
    assert summary["drishti"]["finished"] == 1
    assert summary["drishti"]["correct"] == 1


def test_csv_export_quotes_formula_like_answers(client):
    mark(client, finish(client, start(client), answer="=HYPERLINK(\"http://x\")"))
    reply = client.get("/attempts/export.csv")
    assert reply.headers["content-type"].startswith("text/csv")
    rows = list(csv.DictReader(io.StringIO(reply.text)))
    assert rows[0]["learner"] == "L3"
    assert rows[0]["final_answer"].startswith("'=")
    assert rows[0]["right_answer"] == "True"


# ----- Deleting -----


def test_delete_one_and_delete_all(client):
    a, b = start(client), start(client, learner="L4")
    assert client.delete(f"/attempts/{a['id']}").status_code == 204
    assert [x["id"] for x in client.get("/attempts").json()] == [b["id"]]
    assert client.post("/attempts/delete-all", json={}).status_code == 400
    assert client.post("/attempts/delete-all", json={"confirmed": True}).json() == {"deleted": 1}
    assert client.get("/attempts").json() == []
    assert client.get(f"/attempts/{b['id']}/events").status_code == 404


def test_old_attempts_expire(tmp_path):
    now = [datetime(2026, 1, 1, tzinfo=timezone.utc)]
    store = PilotStore(tmp_path / "d.db", keep_days=90, clock=lambda: now[0])
    request = AttemptStart(learner="L1", lesson_id="bus-a", condition="drishti")
    store.start("a" * 32, request, "Bus A")
    store.add_controls("a" * 32, [Event(t=1, kind="play")])
    now[0] += timedelta(days=89)
    assert store.purge_old() == 0
    now[0] += timedelta(days=2)
    assert store.purge_old() == 1
    assert store.list() == [] and store.events("a" * 32) == []


def test_time_is_measured_on_the_server(tmp_path):
    now = [datetime(2026, 1, 1, tzinfo=timezone.utc)]
    store = PilotStore(tmp_path / "d.db", clock=lambda: now[0])
    attempt = store.start("b" * 32, AttemptStart(learner="L1", lesson_id="bus-a", condition="table"), "Bus A")
    now[0] += timedelta(seconds=83.4)
    assert store.finish(attempt, "stopped").seconds == 83.4


def test_summary_of_nothing():
    summary = summarize([])
    assert summary.final_task_learners == 0
    assert summary.drishti.median_seconds is None


def test_mark_can_be_cleared(tmp_path):
    store = PilotStore(tmp_path / "d.db")
    attempt = store.start("c" * 32, AttemptStart(learner="L1", lesson_id="bus-a", condition="table"), "Bus A")
    store.finish(attempt, "x")
    store.mark(attempt.id, Mark(right_answer=True, two_readings=True))
    assert store.mark(attempt.id, Mark()).met_target is None


def test_pilot_tutor_cannot_skip_hint_levels_and_logs_feedback(client):
    a = start(client)
    body = {"lesson_id": "bus-a", "attempt_id": a["id"], "level": 4}
    r = client.post("/tutor/turn", json=body | {"answer": "A steady note means steady speed."}).json()
    assert r["level"] == 1 and r["misconception"] == "pitch_is_speed"
    assert r["verdict"] == "not_yet" and r["evidence_status"] == "conflicting"
    r = client.post("/tutor/turn", json=body | {"answer": ""}).json()
    assert r["level"] == 2
    events = client.get(f"/attempts/{a['id']}/events").json()
    import json
    detail = json.loads(next(e["detail"] for e in events if e["kind"] == "tutor"))
    assert detail["misconception"] == "pitch_is_speed" and detail["evidence_status"] == "conflicting"


def test_latest_ambiguous_answer_clears_previous_tutor_verdict(client):
    a = start(client)
    body = {"lesson_id": "bus-a", "attempt_id": a["id"], "level": 0}
    r = client.post("/tutor/turn", json=body | {"answer": "It stopped from 4 to 7 minutes at 2 km."}).json()
    assert r["verdict"] == "correct"
    client.post("/tutor/turn", json=body | {"answer": "not sure"})
    saved = next(row for row in client.get("/attempts").json() if row["id"] == a["id"])
    assert saved["ai_verdict"] is None
