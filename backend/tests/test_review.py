"""Phase 3: the teacher corrects a table, locks it, and only then students get it."""

import sqlite3

from app.config import Settings
from app.extractors import ExtractionError, MockExtractor
from app.db import GraphStore
from tests.test_api import FailingExtractor, make_client, upload

HINDI = {"title": "बस A का दूरी-समय ग्राफ़", "question": "बस A कब रुकी?", "x_label": "समय", "y_label": "दूरी"}


# Only the title: the rest falls back to English.
KANNADA = {"title": "ಬಸ್‌ನ ದೂರ-ಸಮಯ ಗ್ರಾಫ್", "question": "", "x_label": "", "y_label": ""}


def review_body(record, **changes):
    body = {"revision": record["revision"], "table": record["table"], "question": record["question"], "hindi": HINDI, "kannada": KANNADA}
    body.update(changes)
    return body


def test_students_get_nothing_before_a_teacher_locks(tmp_path):
    client = make_client(tmp_path)
    upload(client)
    assert client.get("/lessons").json() == []


def test_full_review_flow(tmp_path):
    client = make_client(tmp_path)
    record = upload(client).json()

    # The teacher corrects a reading and adds Hindi text.
    table = record["table"]
    table["points"][3]["y"] = 2  # unchanged value, still valid
    saved = client.put(f"/graphs/{record['id']}", json=review_body(record, table=table))
    assert saved.status_code == 200
    assert saved.json()["hindi"]["title"] == HINDI["title"]
    assert saved.json()["status"] == "NEEDS_REVIEW"

    locked = client.post(f"/graphs/{record['id']}/lock", json={"confirmed": True, "revision": saved.json()["revision"]})
    assert locked.status_code == 200
    assert locked.json()["status"] == "LOCKED"
    assert locked.json()["locked_at"]

    lessons = client.get("/lessons").json()
    assert len(lessons) == 1
    lesson = lessons[0]
    assert lesson["title"] == {"en": "Distance-time graph of a bus", "hi": HINDI["title"], "kn": KANNADA["title"]}
    assert lesson["x_axis"]["label"] == {"en": "Time", "hi": "समय", "kn": "Time"}
    assert lesson["x_axis"]["unit"] == "minutes"
    assert [(p["x"], p["y"]) for p in lesson["points"]] == [(0, 0), (2, 1), (4, 2), (7, 2), (9, 3)]
    assert set(lesson) == {"id", "title", "question", "x_axis", "y_axis", "points", "status", "revision"}


def test_edit_is_checked_again(tmp_path):
    client = make_client(tmp_path)
    record = upload(client).json()
    table = record["table"]
    table["points"][2]["y"] = 9  # outside the 0 to 4 axis
    saved = client.put(f"/graphs/{record['id']}", json=review_body(record, table=table)).json()
    assert any("outside the y axis" in p for p in saved["problems"])


def test_problems_block_locking(tmp_path):
    client = make_client(tmp_path)
    record = upload(client).json()
    table = record["table"]
    table["points"][2]["y"] = 9
    saved = client.put(f"/graphs/{record['id']}", json=review_body(record, table=table)).json()
    response = client.post(f"/graphs/{record['id']}/lock", json={"confirmed": True, "revision": saved["revision"]})
    assert response.status_code == 400
    assert "outside the y axis" in response.json()["detail"]
    assert client.get("/lessons").json() == []


def test_lock_needs_confirmation_and_a_question(tmp_path):
    client = make_client(tmp_path)
    record = upload(client, question="").json()
    no_confirm = client.post(f"/graphs/{record['id']}/lock", json={"confirmed": False, "revision": record["revision"]})
    assert no_confirm.status_code == 400
    assert "compared every reading" in no_confirm.json()["detail"]
    no_question = client.post(f"/graphs/{record['id']}/lock", json={"confirmed": True, "revision": record["revision"]})
    assert no_question.status_code == 400
    assert "question" in no_question.json()["detail"]


def test_locked_graph_cannot_be_changed_until_unlocked(tmp_path):
    client = make_client(tmp_path)
    record = upload(client).json()
    client.post(f"/graphs/{record['id']}/lock", json={"confirmed": True, "revision": record["revision"]})
    assert client.put(f"/graphs/{record['id']}", json=review_body(record)).status_code == 409
    assert client.post(f"/graphs/{record['id']}/lock", json={"confirmed": True, "revision": record["revision"]}).status_code == 409

    unlocked = client.post(f"/graphs/{record['id']}/unlock", json={"revision": record["revision"] + 1})
    assert unlocked.json()["status"] == "NEEDS_REVIEW"
    assert unlocked.json()["locked_at"] is None
    assert client.get("/lessons").json() == []  # students lose it at once
    assert client.put(f"/graphs/{record['id']}", json=review_body(unlocked.json())).status_code == 200
    assert client.post(f"/graphs/{record['id']}/unlock", json={"revision": record["revision"] + 3}).status_code == 409


def test_missing_hindi_falls_back_to_english(tmp_path):
    client = make_client(tmp_path)
    record = upload(client).json()
    client.post(f"/graphs/{record['id']}/lock", json={"confirmed": True, "revision": record["revision"]})
    lesson = client.get("/lessons").json()[0]
    assert lesson["title"]["hi"] == lesson["title"]["en"]
    assert lesson["question"]["hi"] == lesson["question"]["en"]


def test_failed_extraction_can_be_typed_in_by_hand(tmp_path):
    good = upload(make_client(tmp_path / "a")).json()
    client = make_client(tmp_path / "b", FailingExtractor())
    failed = upload(client).json()
    assert failed["status"] == "EXTRACTION_FAILED"
    assert client.post(f"/graphs/{failed['id']}/lock", json={"confirmed": True, "revision": failed["revision"]}).status_code == 409
    saved = client.put(f"/graphs/{failed['id']}", json=review_body(failed, table=good["table"])).json()
    assert saved["status"] == "NEEDS_REVIEW"
    assert saved["error"] is None
    assert client.post(f"/graphs/{failed['id']}/lock", json={"confirmed": True, "revision": saved["revision"]}).status_code == 200


def test_too_many_readings_are_refused(tmp_path):
    client = make_client(tmp_path)
    record = upload(client).json()
    table = record["table"]
    table["points"] = [{"x": i, "y": 0} for i in range(101)]
    assert client.put(f"/graphs/{record['id']}", json=review_body(record, table=table)).status_code == 422


def test_tilt_warning_survives_an_edit(tmp_path):
    client = make_client(tmp_path)
    record = upload(client).json()
    # As if the photo had been straightened by 3 degrees on upload.
    with sqlite3.connect(Settings(data_dir=tmp_path).db_path) as conn:
        conn.execute("UPDATE graphs SET rotated_by = 3.0 WHERE id = ?", (record["id"],))
    edited = client.put(f"/graphs/{record['id']}", json=review_body(record)).json()
    assert "tilted by 3.0 degrees" in edited["warnings"][0]["message"]


def test_phase_2_database_gets_new_columns(tmp_path):
    db = tmp_path / "drishti.db"
    with sqlite3.connect(db) as conn:
        conn.execute(
            "CREATE TABLE graphs (id TEXT PRIMARY KEY, status TEXT NOT NULL, question TEXT NOT NULL DEFAULT '',"
            " image_file TEXT NOT NULL, table_json TEXT, problems_json TEXT NOT NULL DEFAULT '[]',"
            " warnings_json TEXT NOT NULL DEFAULT '[]', extractor TEXT NOT NULL, error TEXT, created_at TEXT NOT NULL)"
        )
        conn.execute(
            "INSERT INTO graphs (id, status, image_file, extractor, created_at) VALUES ('a' , 'NEEDS_REVIEW', 'a.png', 'mock', 't')"
        )
    record, _ = GraphStore(db).get("a")
    assert record.hindi.title == "" and record.kannada.title == "" and record.rotated_by == 0 and record.locked_at is None


class FlakyExtractor:
    """Fails the first time (Gemini busy), then reads the graph."""

    def __init__(self):
        self.calls = 0

    def extract(self, png):
        self.calls += 1
        if self.calls == 1:
            raise ExtractionError("gemini-test refused the request (HTTP 504): Deadline expired")
        return MockExtractor().extract(png)


def test_failed_graph_can_be_read_again(tmp_path):
    client = make_client(tmp_path, FlakyExtractor())
    failed = upload(client, question="Calculate the speed of the cyclist between 0 and 10 seconds.").json()
    assert failed["status"] == "EXTRACTION_FAILED"
    again = client.post(f"/graphs/{failed['id']}/read-again", json={"revision": failed["revision"]})
    assert again.status_code == 200
    record = again.json()
    assert record["status"] == "NEEDS_REVIEW"
    assert record["error"] is None
    assert record["question"] == "Calculate the speed of the cyclist between 0 and 10 seconds."
    assert len(record["table"]["points"]) == 5
    assert client.get(f"/graphs/{failed['id']}").json() == record  # stored, not just returned


def test_only_failed_graphs_can_be_read_again(tmp_path):
    client = make_client(tmp_path)
    record = upload(client).json()
    assert client.post(f"/graphs/{record['id']}/read-again", json={"revision": record["revision"]}).status_code == 409


def test_typing_a_failed_graph_in_clears_the_stored_error(tmp_path):
    good = upload(make_client(tmp_path / "a")).json()
    client = make_client(tmp_path / "b", FailingExtractor())
    failed = upload(client).json()
    client.put(f"/graphs/{failed['id']}", json=review_body(failed, table=good["table"]))
    assert client.get(f"/graphs/{failed['id']}").json()["error"] is None
