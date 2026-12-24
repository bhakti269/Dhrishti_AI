from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.config import Settings
from app.extractors import ExtractionError, MockExtractor
from app.main import create_app

SAMPLE = Path(__file__).resolve().parent.parent / "samples" / "bus-a.png"


class FailingExtractor:
    def extract(self, png):
        raise ExtractionError("gemini-test refused the request (HTTP 500): test")


def make_client(tmp_path, extractor=None) -> TestClient:
    settings = Settings(extractor="mock", data_dir=tmp_path, voice_dir=tmp_path / "no-voice")
    return TestClient(create_app(settings, extractor or MockExtractor()))


@pytest.fixture
def client(tmp_path):
    return make_client(tmp_path)


def upload(client, question="When did the bus stop, and how do you know?"):
    with SAMPLE.open("rb") as f:
        return client.post("/graphs", files={"file": ("bus-a.png", f, "image/png")}, data={"question": question})


def test_health_never_shows_a_key(client):
    body = client.get("/health").json()
    assert body == {"status": "ok", "extractor": "mock", "model": None, "key_configured": False, "voices": [], "tutor": "offline", "tutor_model": None}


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
