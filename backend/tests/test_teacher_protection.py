"""Teacher access boundaries and publication concurrency regressions."""

import sqlite3
from concurrent.futures import ThreadPoolExecutor

import pytest
from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app
from app.teacher_auth import COOKIE
from tests.test_api import TEST_PASSWORD, sign_in, upload
from tests.test_review import review_body

ID = "0" * 32


@pytest.fixture
def clients(tmp_path):
    app = create_app(Settings(data_dir=tmp_path, teacher_password=TEST_PASSWORD))
    return sign_in(TestClient(app)), TestClient(app)


@pytest.mark.parametrize("method,path,body", [
    ("GET", "/graphs", None),
    ("POST", "/graphs", None),
    ("GET", f"/graphs/{ID}", None),
    ("GET", f"/graphs/{ID}/image", None),
    ("PUT", f"/graphs/{ID}", {}),
    ("POST", f"/graphs/{ID}/read-again", {"revision": 1}),
    ("POST", f"/graphs/{ID}/lock", {"revision": 1, "confirmed": True}),
    ("POST", f"/graphs/{ID}/unlock", {"revision": 1}),
    ("POST", "/attempts", {"learner": "L1", "lesson_id": "bus-a", "condition": "drishti"}),
    ("GET", "/attempts", None),
    ("GET", "/attempts/summary", None),
    ("GET", "/attempts/export.csv", None),
    ("GET", f"/attempts/{ID}/events", None),
    ("PUT", f"/attempts/{ID}/mark", {"right_answer": True}),
    ("DELETE", f"/attempts/{ID}", None),
    ("POST", "/attempts/delete-all", {"confirmed": True}),
])
def test_teacher_endpoints_reject_anonymous(clients, method, path, body):
    _, student = clients
    response = student.request(method, path, json=body)
    assert response.status_code == 401
    assert response.headers["cache-control"] == "no-store"


def test_student_library_and_tutor_require_no_login(clients):
    _, student = clients
    assert len(student.get("/lessons/library").json()) == 10
    assert student.get("/lessons").json() == []
    assert student.post("/tutor/turn", json={"lesson_id": "bus-a", "answer": ""}).status_code == 200


def test_no_password_fails_closed(tmp_path):
    client = TestClient(create_app(Settings(data_dir=tmp_path)))
    assert client.get("/teacher/session").json() == {"configured": False, "authenticated": False}
    assert client.get("/graphs").status_code == 503
    assert client.post("/teacher/login", json={"password": TEST_PASSWORD}).status_code == 503
    assert client.get("/lessons/library").status_code == 200


def test_cookie_logout_and_replay(clients):
    teacher, student = clients
    assert teacher.get("/teacher/session").json()["authenticated"]
    login = teacher.post("/teacher/login", json={"password": TEST_PASSWORD})
    cookie = login.headers["set-cookie"].lower()
    assert "httponly" in cookie and "samesite=strict" in cookie
    assert TEST_PASSWORD not in login.text
    token = teacher.cookies.get(COOKIE)
    assert teacher.post("/teacher/logout").status_code == 200
    student.cookies.set(COOKIE, token)
    assert student.get("/graphs").status_code == 401


def test_login_throttle(clients):
    _, student = clients
    for _ in range(5):
        assert student.post("/teacher/login", json={"password": "wrong"}).status_code == 401
    assert student.post("/teacher/login", json={"password": TEST_PASSWORD}).status_code == 429


def test_cross_origin_mutations_are_rejected(clients):
    teacher, student = clients
    headers = {"Origin": "http://untrusted.local"}
    assert student.post("/teacher/login", json={"password": TEST_PASSWORD}, headers=headers).status_code == 403
    assert teacher.post("/attempts/delete-all", json={"confirmed": True}, headers=headers).status_code == 403
    assert teacher.post("/teacher/logout", headers=headers).status_code == 403
    assert teacher.get("/teacher/session").json()["authenticated"]


def test_stale_and_missing_revisions_never_publish(clients):
    teacher, student = clients
    draft = upload(teacher).json()
    url = f"/graphs/{draft['id']}"
    saved = teacher.put(url, json=review_body(draft, question="Changed question?")).json()
    assert saved["revision"] == draft["revision"] + 1
    assert teacher.post(url + "/lock", json={"confirmed": True}).status_code == 422
    assert teacher.post(url + "/lock", json={"confirmed": True, "revision": draft["revision"]}).status_code == 409
    assert student.get("/lessons").json() == []
    lock = teacher.post(url + "/lock", json={"confirmed": True, "revision": saved["revision"]}).json()
    assert lock["status"] == "LOCKED"
    assert teacher.put(url, json=review_body(saved)).status_code == 409
    assert student.get(url + "/image").status_code == 401
    assert student.get("/lessons").json()[0]["question"]["en"] == "Changed question?"
    assert teacher.post(url + "/unlock", json={"revision": lock["revision"]}).status_code == 200
    assert student.get("/lessons").json() == []
    assert student.post("/tutor/turn", json={"lesson_id": draft["id"], "answer": ""}).status_code == 404


def test_concurrent_save_and_lock_only_one_revision_wins(clients):
    teacher, student = clients
    draft = upload(teacher).json()
    url = f"/graphs/{draft['id']}"
    with ThreadPoolExecutor(max_workers=2) as pool:
        save = pool.submit(teacher.put, url, json=review_body(draft, question="New question?"))
        lock = pool.submit(teacher.post, url + "/lock", json={"confirmed": True, "revision": draft["revision"]})
        assert sorted([save.result().status_code, lock.result().status_code]) == [200, 409]
    stored = teacher.get(url).json()
    assert stored["revision"] == draft["revision"] + 1
    if stored["status"] == "LOCKED":
        assert student.get("/lessons").json()[0]["question"]["en"] == draft["question"]
    else:
        assert student.get("/lessons").json() == []


def test_active_pilot_uses_student_capability_and_blocks_unlock(clients):
    teacher, student = clients
    draft = upload(teacher).json()
    url = f"/graphs/{draft['id']}"
    locked = teacher.post(url + "/lock", json={"confirmed": True, "revision": draft["revision"]}).json()
    attempt = teacher.post("/attempts", json={"learner": "L1", "lesson_id": draft["id"], "lesson_revision": locked["revision"], "condition": "drishti"}).json()
    attempt_url = f"/attempts/{attempt['id']}"
    assert teacher.post(url + "/unlock", json={"revision": locked["revision"]}).status_code == 409
    assert student.post(attempt_url + "/events", json={"events": [{"t": 1, "kind": "play"}]}).status_code == 200
    assert student.get(attempt_url + "/events").status_code == 401
    assert student.post(attempt_url + "/finish", json={"final_answer": "At 4 to 7 minutes."}).status_code == 200
    assert teacher.post(url + "/unlock", json={"revision": locked["revision"]}).status_code == 200


def test_invalid_legacy_lock_is_not_public(tmp_path):
    client = sign_in(TestClient(create_app(Settings(data_dir=tmp_path, teacher_password=TEST_PASSWORD))))
    draft = upload(client).json()
    with sqlite3.connect(tmp_path / "drishti.db") as conn:
        conn.execute("UPDATE graphs SET status = 'LOCKED', locked_at = NULL WHERE id = ?", (draft["id"],))
    assert client.get("/lessons").json() == []
    assert client.post("/tutor/turn", json={"lesson_id": draft["id"], "answer": ""}).status_code == 404


def test_stale_student_snapshot_cannot_start_pilot_or_tutor(clients):
    teacher, student = clients
    draft = upload(teacher).json()
    url = f"/graphs/{draft['id']}"
    old = teacher.post(url + "/lock", json={"confirmed": True, "revision": draft["revision"]}).json()
    unlocked = teacher.post(url + "/unlock", json={"revision": old["revision"]}).json()
    saved = teacher.put(url, json=review_body(unlocked, question="New version?")).json()
    new = teacher.post(url + "/lock", json={"confirmed": True, "revision": saved["revision"]}).json()
    body = {"lesson_id": draft["id"], "lesson_revision": old["revision"], "answer": ""}
    assert student.post("/tutor/turn", json=body).status_code == 409
    assert teacher.post("/attempts", json={**body, "learner": "L1", "condition": "drishti"}).status_code == 409
    body["lesson_revision"] = new["revision"]
    assert student.post("/tutor/turn", json=body).status_code == 200
