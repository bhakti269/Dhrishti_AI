"""Exercise the actual built frontend proxy and disposable backend (stdlib only)."""
import csv
import io
import json
import re
import uuid
from http.cookiejar import CookieJar
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import HTTPCookieProcessor, ProxyHandler, Request, build_opener


def verify(base, password):
    if not __debug__:
        raise RuntimeError("Run verification without Python optimization so checks are enabled.")
    opener = build_opener(ProxyHandler({}), HTTPCookieProcessor(CookieJar()))

    def request(path, method="GET", payload=None, expected=200, raw=False, content_type="application/json", response_type=None):
        headers = {"Origin": base}
        data = None
        if payload is not None:
            data = payload if isinstance(payload, bytes) else json.dumps(payload).encode()
            headers["Content-Type"] = content_type
        try:
            response = opener.open(Request(base + path, data=data, method=method, headers=headers), timeout=20)
        except HTTPError as exc:
            response = exc
        with response:
            body = response.read()
            assert response.status == expected, f"{method} {path}: expected {expected}, got {response.status}"
            if response_type:
                assert response_type in response.headers.get("Content-Type", ""), f"Wrong content type for {path}"
        return body if raw else json.loads(body)

    def api(path, *args, **kwargs):
        return request("/api" + path, *args, **kwargs)

    def check(message):
        print(f"[PASS] {message}", flush=True)

    page = request("/", raw=True).decode()
    assets = re.findall(r'(?:src|href)="(/assets/[^"]+)"', page)
    assert assets and "/src/main.jsx" not in page and "/@vite/client" not in page
    assert any(asset.endswith(".js") for asset in assets)
    assert any(asset.endswith(".css") for asset in assets)
    for asset in assets:
        expected_type = "javascript" if asset.endswith(".js") else "text/css" if asset.endswith(".css") else None
        assert request(asset, raw=True, response_type=expected_type)
    health = api("/health")
    assert health["judge_mode"] and not health["key_configured"]
    assert (health["extractor"], health["tutor"]) == ("mock", "offline")
    assert len(api("/lessons/library")) == 10
    initial = api("/lessons")
    assert len(initial) == 2
    check("Built frontend, API proxy, keyless runtime and fresh lesson library")
    for path in ("/graphs", "/attempts", "/attempts/export.csv", f"/graphs/{initial[0]['id']}/image"):
        api(path, expected=401)
    api("/teacher/login", "POST", {"password": password})
    assert api("/teacher/session")["authenticated"]
    assert not api("/attempts")
    assert api(f"/graphs/{initial[0]['id']}/image", raw=True).startswith(b"\x89PNG")
    check("Teacher authentication and private data boundaries")

    question = "When did the bus stop, and how do you know?"
    boundary = uuid.uuid4().hex
    sample = (Path(__file__).resolve().parents[1] / "backend/samples/bus-a.png").read_bytes()
    upload = (
        f'--{boundary}\r\nContent-Disposition: form-data; name="question"\r\n\r\n{question}\r\n'
        f'--{boundary}\r\nContent-Disposition: form-data; name="file"; filename="bus-a.png"\r\n'
        'Content-Type: image/png\r\n\r\n'
    ).encode() + sample + f"\r\n--{boundary}--\r\n".encode()
    draft = api("/graphs", "POST", upload, expected=201,
                content_type=f"multipart/form-data; boundary={boundary}")
    assert draft["status"] == "NEEDS_REVIEW" and draft["extractor"] == "mock"
    graph_id = draft["id"]
    path = f"/graphs/{graph_id}"
    assert api("/lessons") == initial
    api("/tutor/turn", "POST", {"lesson_id": graph_id}, expected=404)
    api(path + "/lock", "POST", {"revision": draft["revision"], "confirmed": False}, expected=400)
    edited = api(path, "PUT", {"revision": draft["revision"], "table": draft["table"], "question": question})
    api(path + "/lock", "POST", {"revision": draft["revision"], "confirmed": True}, expected=409)
    locked = api(path + "/lock", "POST", {"revision": edited["revision"], "confirmed": True})
    assert locked["status"] == "LOCKED"
    assert any(lesson["id"] == graph_id and lesson["revision"] == locked["revision"] for lesson in api("/lessons"))
    check("Upload, review, explicit confirmation, stale revision and publication")

    answer = "It stopped from 4 to 7 minutes because the distance stayed 2 km"
    correct = api("/tutor/turn", "POST", {"lesson_id": "bus-a", "answer": answer})
    assert (correct["verdict"], correct["evidence_status"]) == ("correct", "verified")
    confused = api("/tutor/turn", "POST", {"lesson_id": "bus-a", "level": 1,
                  "answer": "The bus moved at a steady speed because the sound stayed the same"})
    assert (confused["verdict"], confused["misconception"]) == ("not_yet", "pitch_is_speed")
    check("Grounded tutoring and misconception handling")

    api("/attempts", "POST", {"learner": "L1", "lesson_id": "bus-a", "condition": "table",
        "coaching": False, "source": "participant", "consent_confirmed": True}, expected=409)
    attempt = api("/attempts", "POST", {"learner": "DEMO1", "lesson_id": graph_id,
        "lesson_revision": locked["revision"], "condition": "drishti", "coaching": True,
        "source": "rehearsal"}, expected=201)
    ap = f"/attempts/{attempt['id']}"
    api(path + "/unlock", "POST", {"revision": locked["revision"]}, expected=409)
    api("/teacher/logout", "POST")
    batch = {"batch_id": str(uuid.uuid4()), "events": [{"t": 0, "kind": "play"}]}
    api(ap + "/events", "POST", batch)
    api(ap + "/events", "POST", batch)
    reply = api("/tutor/turn", "POST", {"lesson_id": graph_id, "lesson_revision": locked["revision"],
                                       "attempt_id": attempt["id"], "answer": answer})
    assert reply["evidence_status"] == "verified"
    finished = api(ap + "/finish", "POST", {"final_answer": answer})
    assert finished["ended_at"]
    api("/teacher/login", "POST", {"password": password})
    api(ap + "/mark", "PUT", {"right_answer": True, "two_readings": True})
    api("/teacher/logout", "POST")
    retried = api(ap + "/finish", "POST", {"final_answer": answer})
    assert retried["right_answer"] is None and retried["two_readings"] is None
    api("/teacher/login", "POST", {"password": password})
    assert sum(e["kind"] == "play" for e in api(ap + "/events")) == 1
    evidence = api("/attempts/summary?source=participant")["evidence"]
    assert evidence["enrolled"] == 0 and evidence["target_status"] == "pending"
    def rows(source):
        return list(csv.DictReader(io.StringIO(api("/attempts/export.csv?source=" + source, raw=True).decode("utf-8-sig"))))
    assert len(rows("rehearsal")) == 1 and not rows("participant")
    api(path + "/unlock", "POST", {"revision": locked["revision"]})
    assert api("/lessons") == initial
    api("/tutor/turn", "POST", {"lesson_id": graph_id}, expected=404)
    check("Rehearsal timing, retry, marking, isolated CSV evidence and withdrawal")
    if "kn" in health["voices"]:
        voice = api("/speech", "POST", {"lang": "kn", "text": "\u0ca6\u0cc2\u0cb0"}, raw=True)
        assert voice[:4] == b"RIFF" and voice[8:12] == b"WAVE"
        check("Optional Kannada speech endpoint")
    else:
        print("[SKIP] Optional Kannada voice model not installed", flush=True)
    print("Judge verification passed. Temporary data will be removed.", flush=True)
