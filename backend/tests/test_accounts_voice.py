from fastapi.testclient import TestClient
from app.config import Settings
from app.main import create_app
from app.transcription import MAX_AUDIO_BYTES, Transcriber

PASSWORD = "test-only-password"


def login(client, username, password=PASSWORD):
    return client.post("/auth/login", json={"username": username, "password": password})


def test_accounts_and_revocation(tmp_path):
    settings = Settings(data_dir=tmp_path, admin_password=PASSWORD)
    app = create_app(settings)
    admin, learner = TestClient(app), TestClient(app)
    assert learner.get("/auth/users").status_code == 401
    assert login(admin, "admin").json()["user"]["role"] == "admin"
    assert admin.get("/graphs").status_code == 200
    body = {"username": "Pupil", "role": "student", "password": PASSWORD}
    assert admin.post("/auth/users", json=body, headers={"Origin": "https://unknown.example"}).status_code == 403
    assert admin.post("/auth/users", json=body).status_code == 201
    assert admin.post("/auth/users", json=body).status_code == 409
    assert PASSWORD not in admin.get("/auth/users").text
    assert login(learner, "pupil").status_code == 200
    for url in ["/graphs", "/attempts", "/auth/users"]:
        assert learner.get(url).status_code == 403
    update = {"role": "teacher", "active": True}
    assert admin.put("/auth/users/admin", json=update).status_code == 403
    assert admin.put("/auth/users/pupil", json=update).status_code == 200
    assert learner.get("/auth/session").json()["user"] is None
    learner = TestClient(create_app(settings))
    assert login(learner, "pupil").status_code == 200
    assert learner.get("/graphs").status_code == 200
    assert learner.post("/auth/users", json=body).status_code == 403
    assert admin.put("/auth/users/pupil", json={**update, "active": False}).status_code == 200
    assert learner.get("/graphs").status_code == 401
    assert login(learner, "pupil").status_code == 401
    assert admin.post("/auth/logout").status_code == 200
    assert admin.get("/auth/users").status_code == 401


def test_audio_route(tmp_path, monkeypatch):
    client = TestClient(create_app(Settings(data_dir=tmp_path)))
    assert client.get("/voice/status").json() == {"mode": None}

    def send(audio=b"sample", mime="audio/webm", lang="en"):
        return client.post("/voice/transcribe", files={"file": ("clip", audio, mime)}, data={"lang": lang})

    assert send().status_code == 503
    assert send(mime="text/plain").status_code == 400
    assert send(lang="xx").status_code == 422
    assert send(b"x" * (MAX_AUDIO_BYTES + 1)).status_code == 413
    monkeypatch.setattr(Transcriber, "transcribe", lambda self, audio, mime, lang, commands: lang + " " + mime)
    assert send(lang="kn").json() == {"text": "kn audio/webm"}
