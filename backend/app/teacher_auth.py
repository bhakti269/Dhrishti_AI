"""Single-teacher, local-pilot session boundary. No credentials in student data."""

import hashlib
import hmac
import secrets
import time
from collections import deque
from threading import Lock
from urllib.parse import urlsplit

from fastapi import HTTPException, Request, Response

COOKIE = "drishti_teacher"
SESSION_SECONDS = 8 * 60 * 60


class TeacherAuth:
    def __init__(self, password: str, secure: bool, origins: list[str]):
        self.configured = 12 <= len(password) <= 256
        self._password = self._digest(password)
        self.secure = secure
        self.origins = set(origins)
        self._sessions: dict[bytes, float] = {}
        self._failures: deque[float] = deque()
        self._lock = Lock()

    @staticmethod
    def _digest(value: str) -> bytes:
        return hashlib.sha256(value.encode("utf-8")).digest()

    def check_origin(self, request: Request):
        # Non-browser clients may omit Origin; browsers cannot forge it.
        origin = request.headers.get("origin")
        if origin is not None and origin not in self.origins:
            try:
                parsed = urlsplit(origin)
            except ValueError:
                raise HTTPException(403, "This request came from an untrusted origin.") from None
            if parsed.scheme != request.url.scheme or parsed.netloc != request.url.netloc:
                raise HTTPException(403, "This request came from an untrusted origin.")

    def authenticated(self, request: Request) -> bool:
        token = request.cookies.get(COOKIE)
        if not self.configured or not token:
            return False
        with self._lock:
            return self._sessions.get(self._digest(token), 0) > time.monotonic()

    def require_teacher(self, request: Request):
        if not self.configured:
            raise HTTPException(503, "Teacher access is not configured.")
        if request.method not in {"GET", "HEAD", "OPTIONS"}:
            self.check_origin(request)
        if not self.authenticated(request):
            raise HTTPException(401, "Sign in as a teacher first.")

    def login(self, request: Request, response: Response, password: str):
        self.check_origin(request)
        if not self.configured:
            raise HTTPException(503, "Teacher access is not configured.")
        with self._lock:
            now = time.monotonic()
            while self._failures and self._failures[0] <= now - 60:
                self._failures.popleft()
            if len(self._failures) >= 5:
                raise HTTPException(429, "Too many sign-in attempts. Try again in a minute.")
            if not hmac.compare_digest(self._digest(password), self._password):
                self._failures.append(now)
                raise HTTPException(401, "Incorrect teacher password.")
            self._sessions = {k: v for k, v in self._sessions.items() if v > now}
            old = request.cookies.get(COOKIE)
            if old:
                self._sessions.pop(self._digest(old), None)
            while len(self._sessions) >= 32:
                self._sessions.pop(next(iter(self._sessions)))
            token = secrets.token_urlsafe(32)
            self._sessions[self._digest(token)] = now + SESSION_SECONDS
        response.set_cookie(COOKIE, token, max_age=SESSION_SECONDS, httponly=True,
                            secure=self.secure, samesite="strict", path="/")

    def logout(self, request: Request, response: Response):
        self.check_origin(request)
        token = request.cookies.get(COOKIE)
        if token:
            with self._lock:
                self._sessions.pop(self._digest(token), None)
        response.delete_cookie(COOKIE, path="/", httponly=True,
                               secure=self.secure, samesite="strict")
