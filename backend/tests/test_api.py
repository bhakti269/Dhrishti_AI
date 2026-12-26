from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.config import Settings
from app.extractors import ExtractionError, MockExtractor
from app.main import create_app

TEST_PASSWORD = "test-teacher-password"


def sign_in(client):
    assert client.post("/teacher/login", json={"password": TEST_PASSWORD}).status_code == 200
    return client


SAMPLE = Path(__file__).resolve().parent.parent / "samples" / "bus-a.png"


class FailingExtractor:
    def extract(self, png):
        raise ExtractionError("gemini-test refused the request (HTTP 500): test")


def make_client(tmp_path, extractor=None) -> TestClient:
    settings = Settings(extractor="mock", data_dir=tmp_path, voice_dir=tmp_path / "no-voice", teacher_password=TEST_PASSWORD)
    return sign_in(TestClient(create_app(settings, extractor or MockExtractor())))


@pytest.fixture
def client(tmp_path):
    return make_client(tmp_path)


def upload(client, question="When did the bus stop, and how do you know?"):
    with SAMPLE.open("rb") as f:
        return client.post("/graphs", files={"file": ("bus-a.png", f, "image/png")}, data={"question": question})


def test_health_never_shows_a_key(client):
    body = client.get("/health").json()
    assert body == {"status": "ok", "judge_mode": False, "extractor": "mock", "model": None, "key_configured": False, "voices": [], "tutor": "offline", "tutor_model": None}


def test_upload_reads_and_checks_the_graph(client):
    response = upload(client)
    assert response.status_code == 201
    record = response.json()
    assert record["status"] == "NEEDS_REVIEW"
    assert record["question"] == "When did the bus stop, and how do you know?"
    assert record["extractor"] == "mock"
    assert record["problems"] == []
    assert [(p["x"], p["y"]) for p in record["table"]["points"]] == [(0, 0), (2, 1), (4, 2), (7, 2), (9, 3)]
    assert record["table"]["x_axis"]["unit"] == "minutes"


def test_uploaded_graph_can_be_read_back(client):
    record = upload(client).json()
    assert client.get(f"/graphs/{record['id']}").json() == record
    assert [g["id"] for g in client.get("/graphs").json()] == [record["id"]]
    image = client.get(f"/graphs/{record['id']}/image")
    assert image.status_code == 200
    assert image.headers["content-type"] == "image/png"


def test_not_an_image_is_refused(client):
    response = client.post("/graphs", files={"file": ("notes.txt", b"hello", "text/plain")})
    assert response.status_code == 400
    assert "not a readable image" in response.json()["detail"]


def test_unknown_and_malformed_ids(client):
    assert client.get("/graphs/" + "0" * 32).status_code == 404
    assert client.get("/graphs/../secret").status_code in (404, 422)
    assert client.get("/graphs/not-an-id/image").status_code == 422


def test_failed_extraction_is_stored_with_its_reason(tmp_path):
    client = make_client(tmp_path, FailingExtractor())
    record = upload(client).json()
    assert record["status"] == "EXTRACTION_FAILED"
    assert record["table"] is None
    assert "HTTP 500" in record["error"]


class BrokenExtractor:
    def extract(self, png):
        raise RuntimeError("an error nobody expected")


def test_unexpected_reader_error_never_crashes_the_upload(tmp_path):
    client = make_client(tmp_path, BrokenExtractor())
    response = upload(client)
    assert response.status_code == 201
    record = response.json()
    assert record["status"] == "EXTRACTION_FAILED"
    assert "Please try again" in record["error"]
    assert "nobody expected" not in record["error"]  # no internal details for the teacher


@pytest.mark.parametrize("kind,status,retryable", [
    ("unsupported", "UNSUPPORTED", False),
    ("uncertain", "REVIEW_REQUIRED", True),
])
def test_non_extractable_graph_is_not_a_lesson(tmp_path, kind, status, retryable):
    from app.extractors import UncertainGraph, UnsupportedGraph

    class ClassifiedReader:
        def extract(self, png):
            error = UnsupportedGraph if kind == "unsupported" else UncertainGraph
            raise error("test decision", "test-model", kind)

    client = make_client(tmp_path, ClassifiedReader())
    record = upload(client).json()
    url = f"/graphs/{record['id']}"
    assert record["status"] == status
    assert record["table"] is None
    assert record["extractor"] == "test-model"
    assert client.post(url + "/lock", json={"confirmed": True, "revision": record["revision"]}).status_code == 409
    assert client.get(f"/lessons/{record['id']}").status_code == 404
    assert client.post(url + "/read-again", json={"revision": record["revision"]}).status_code == (200 if retryable else 409)
    edit = {"revision": record["revision"] + int(retryable), "table": MockExtractor().extract(b"")[0].model_dump(), "question": "test?"}
    assert client.put(url, json=edit).status_code == (200 if retryable else 409)


def test_a_wrong_upload_can_be_deleted_with_its_photo(client, tmp_path):
    wrong, right = upload(client).json()["id"], upload(client).json()["id"]
    this = {"revision": 1}
    photos = lambda: len(list(tmp_path.rglob("*.png")))
    before = photos()
    assert client.delete(f"/graphs/{wrong}", params=this).status_code == 204
    assert [g["id"] for g in client.get("/graphs").json()] == [right]
    assert photos() == before - 1
    assert client.get(f"/graphs/{right}/image").status_code == 200
    assert client.delete(f"/graphs/{wrong}", params=this).status_code == 404


def test_a_locked_graph_cannot_be_deleted(client):
    graph = upload(client).json()["id"]
    assert client.post(f"/graphs/{graph}/lock", json={"confirmed": True, "revision": 1}).status_code == 200
    assert client.delete(f"/graphs/{graph}", params={"revision": 2}).status_code == 409
    assert [lesson["id"] for lesson in client.get("/lessons").json()] == [graph]


def test_only_the_revision_the_teacher_saw_can_be_deleted(client):
    graph = upload(client).json()["id"]
    assert client.delete(f"/graphs/{graph}").status_code == 422  # no revision
    assert client.delete(f"/graphs/{graph}", params={"revision": 2}).status_code == 409
    assert client.get(f"/graphs/{graph}").status_code == 200


def test_a_student_cannot_delete_a_graph(client):
    graph = upload(client).json()["id"]
    client.post("/teacher/logout", json={})
    assert client.delete(f"/graphs/{graph}", params={"revision": 1}).status_code == 401
    assert client.get("/teacher/session").json()["authenticated"] is False
    assert sign_in(client).get(f"/graphs/{graph}").status_code == 200
