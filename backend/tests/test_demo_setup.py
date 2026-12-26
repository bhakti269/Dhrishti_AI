"""Submission smoke tests: first boot, restart, and explicit no-key/live modes."""

from fastapi.testclient import TestClient

from app.config import Settings, get_settings
from app.main import create_app
from tests.test_api import TEST_PASSWORD, sign_in


def test_fresh_demo_has_locked_graphs_and_no_pilot_data(tmp_path):
    settings = Settings(data_dir=tmp_path, seed_demo=True, teacher_password=TEST_PASSWORD)
    with TestClient(create_app(settings)) as client:
        sign_in(client)
        health = client.get("/health").json()
        assert health["extractor"] == "mock"
        assert health["tutor"] == "offline"
        assert health["key_configured"] is False
        graphs = client.get("/graphs").json()
        assert len(graphs) == 2
        assert all(graph["status"] == "LOCKED" for graph in graphs)
        lesson_ids = {lesson["id"] for lesson in client.get("/lessons").json()}
        assert lesson_ids == {graph["id"] for graph in graphs}
        assert client.get("/attempts").json() == []
        for graph in graphs:
            assert client.get(f"/graphs/{graph['id']}/image").status_code == 200

        # A teacher change survives restart; seeding must never reset a database.
        assert client.post(f"/graphs/{graphs[0]['id']}/unlock", json={"revision": graphs[0]["revision"]}).status_code == 200

    with TestClient(create_app(settings)) as client:
        sign_in(client)
        assert len(client.get("/graphs").json()) == 2
        assert len(client.get("/lessons").json()) == 1


def test_demo_graphs_have_every_text_in_hindi_and_kannada(tmp_path):
    scripts = {"hi": ("\u0900", "\u097f"), "kn": ("\u0c80", "\u0cff")}
    with TestClient(create_app(Settings(data_dir=tmp_path, seed_demo=True, teacher_password=TEST_PASSWORD))) as client:
        for lesson in client.get("/lessons").json():
            texts = [lesson["title"], lesson["question"], lesson["x_axis"]["label"], lesson["y_axis"]["label"]]
            for text in texts:
                for lang, (first, last) in scripts.items():
                    assert any(first <= letter <= last for letter in text[lang]), (lang, text)


def test_existing_empty_database_is_not_reseeded(tmp_path):
    create_app(Settings(data_dir=tmp_path))
    with TestClient(create_app(Settings(data_dir=tmp_path, seed_demo=True, teacher_password=TEST_PASSWORD))) as client:
        sign_in(client)
        assert client.get("/graphs").json() == []


def test_modes_with_and_without_a_key(tmp_path, monkeypatch):
    monkeypatch.setenv("DRISHTI_DATA_DIR", str(tmp_path))
    monkeypatch.setenv("DRISHTI_SEED_DEMO", "0")
    monkeypatch.setenv("GEMINI_API_KEY", "")
    monkeypatch.setenv("DRISHTI_EXTRACTOR", "mock")
    monkeypatch.setenv("DRISHTI_TUTOR", "offline")
    with TestClient(create_app(get_settings())) as client:
        assert client.get("/health").json()["key_configured"] is False

    # Construct the real Gemini clients but do not send external requests.
    # A CI/sandbox proxy is irrelevant to this local construction test.
    monkeypatch.setenv("NO_PROXY", "*")
    monkeypatch.setenv("no_proxy", "*")
    monkeypatch.setenv("GEMINI_API_KEY", "test-key-not-for-network-use")
    monkeypatch.setenv("DRISHTI_EXTRACTOR", "gemini")
    monkeypatch.setenv("DRISHTI_TUTOR", "gemini")
    with TestClient(create_app(get_settings())) as client:
        health = client.get("/health").json()
        assert health["key_configured"] is True
        assert health["extractor"] == health["tutor"] == "gemini"
        assert "test-key-not-for-network-use" not in str(health)


def test_judge_demo_rejects_participant_enrollment(tmp_path):
    with TestClient(create_app(Settings(data_dir=tmp_path, seed_demo=True, judge_mode=True,
                                        teacher_password=TEST_PASSWORD))) as client:
        sign_in(client)
        assert client.get("/health").json()["judge_mode"] is True
        response = client.post("/attempts", json={
            "learner": "L1", "lesson_id": "bus-a", "condition": "table",
            "coaching": False, "source": "participant", "consent_confirmed": True,
        })
        assert response.status_code == 409
        assert client.get("/attempts").json() == []
        assert client.get("/attempts/summary").json()["evidence"]["target_status"] == "pending"


def test_judge_mode_rejects_provider_configuration(tmp_path):
    import pytest
    for overrides in ({"extractor": "gemini"}, {"tutor": "gemini"}, {"gemini_api_key": "test"}):
        with pytest.raises(ValueError, match="Judge mode requires"):
            create_app(Settings(data_dir=tmp_path, judge_mode=True, **overrides))
