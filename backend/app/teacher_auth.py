"""Individual role-based accounts and revocable, server-side sessions."""

import hashlib
import hmac
import re
import secrets
import sqlite3
import time
from collections import deque
from contextlib import contextmanager
from pathlib import Path
from threading import RLock
from urllib.parse import urlsplit

from fastapi import HTTPException, Request, Response

COOKIE = "drishti_teacher"  # preserve existing local clients
SESSION_SECONDS = 8 * 60 * 60
ROLES = ("student", "teacher", "admin")
USERNAME = re.compile(r"[a-z0-9][a-z0-9_.-]{2,39}")
ROUNDS = 310_000


def _hash_password(password: str, salt: bytes) -> bytes:
    return hashlib.pbkdf2_hmac("sha256", password.encode(), salt, ROUNDS)


class TeacherAuth:
    def __init__(self, password: str, secure: bool, origins: list[str], *,
                 path: Path, admin_password: str = ""):
        self.path = path
        path.parent.mkdir(parents=True, exist_ok=True)
        self.secure = secure
        self.origins = set(origins)
        self._lock = RLock()
        self._failures: dict[str, deque[float]] = {}
        self._dummy_salt = secrets.token_bytes(16)
        with self._connect() as db:
            db.executescript("""
                CREATE TABLE IF NOT EXISTS accounts (
                    username TEXT PRIMARY KEY, role TEXT NOT NULL,
                    salt BLOB NOT NULL, password_hash BLOB NOT NULL,
                    active INTEGER NOT NULL DEFAULT 1, bootstrap INTEGER NOT NULL DEFAULT 0
                );
                CREATE TABLE IF NOT EXISTS sessions (
                    token BLOB PRIMARY KEY, username TEXT NOT NULL REFERENCES accounts(username),
                    expires REAL NOT NULL
                );
            """)
            for username, role, secret in (("teacher", "teacher", password), ("admin", "admin", admin_password)):
                if 12 <= len(secret) <= 256:
                    existing = db.execute("SELECT * FROM accounts WHERE username=?", (username,)).fetchone()
                    if existing and existing["bootstrap"] and existing["active"] and hmac.compare_digest(
                        _hash_password(secret, existing["salt"]), existing["password_hash"]
                    ):
                        continue
                    salt = secrets.token_bytes(16)
                    db.execute("""INSERT INTO accounts VALUES (?, ?, ?, ?, 1, 1)
                        ON CONFLICT(username) DO UPDATE SET role=excluded.role, salt=excluded.salt,
                        password_hash=excluded.password_hash, active=1, bootstrap=1""",
                        (username, role, salt, _hash_password(secret, salt)))
                    db.execute("DELETE FROM sessions WHERE username=?", (username,))
                else:
                    db.execute("UPDATE accounts SET active=0 WHERE username=? AND bootstrap=1", (username,))
                    db.execute("DELETE FROM sessions WHERE username=?", (username,))
            db.execute("DELETE FROM sessions WHERE expires <= ?", (time.time(),))

    @contextmanager
    def _connect(self):
        db = sqlite3.connect(self.path)
        db.row_factory = sqlite3.Row
        try:
            with db:
                yield db
        finally:
            db.close()

    @property
    def configured(self):
        with self._connect() as db:
            return bool(db.execute("SELECT 1 FROM accounts WHERE active=1 AND role IN ('teacher','admin') LIMIT 1").fetchone())

    @property
    def accounts_configured(self):
        with self._connect() as db:
            return bool(db.execute("SELECT 1 FROM accounts WHERE active=1 LIMIT 1").fetchone())

    @staticmethod
    def _digest(value: str) -> bytes:
        return hashlib.sha256(value.encode()).digest()

    @staticmethod
    def _public(row):
        return {"username": row["username"], "role": row["role"], "active": bool(row["active"]),
                "managed": bool(row["bootstrap"])}

    def check_origin(self, request: Request):
        origin = request.headers.get("origin")
        if origin is not None and origin not in self.origins:
            try:
                parsed = urlsplit(origin)
            except ValueError:
                raise HTTPException(403, "This request came from an untrusted origin.") from None
            if parsed.scheme != request.url.scheme or parsed.netloc != request.url.netloc:
                raise HTTPException(403, "This request came from an untrusted origin.")

    def user(self, request: Request):
        token = request.cookies.get(COOKIE)
        if not token:
            return None
        with self._connect() as db:
            row = db.execute("""SELECT a.* FROM accounts a JOIN sessions s ON a.username=s.username
                WHERE s.token=? AND s.expires>? AND a.active=1""", (self._digest(token), time.time())).fetchone()
            return self._public(row) if row else None

    def authenticated(self, request: Request) -> bool:
        user = self.user(request)
        return bool(user and user["role"] in ("teacher", "admin"))

    def _require(self, request: Request, roles: tuple[str, ...]):
        if request.method not in {"GET", "HEAD", "OPTIONS"}:
            self.check_origin(request)
        user = self.user(request)
        if not user:
            raise HTTPException(401, "Sign in as a teacher first." if "teacher" in roles else "Sign in first.")
        if user["role"] not in roles:
            raise HTTPException(403, "Your account does not have permission to do this.")
        return user

    def require_teacher(self, request: Request):
        if not self.configured:
            raise HTTPException(503, "Teacher access is not configured.")
        return self._require(request, ("teacher", "admin"))

    def require_admin(self, request: Request):
        return self._require(request, ("admin",))

    def login(self, request: Request, response: Response, password: str, username: str = "teacher", *, legacy=True):
        self.check_origin(request)
        if legacy and not self.configured:
            raise HTTPException(503, "Teacher access is not configured.")
        username = username.strip().lower()
        ip = request.client.host if request.client else "unknown"
        with self._lock, self._connect() as db:
            now = time.time()
            # Limit by client and username; prune old buckets to bound memory.
            self._failures = {k: deque(x for x in v if x > now - 60)
                              for k, v in self._failures.items() if v and v[-1] > now - 60}
            keys = (f"ip:{ip}", f"user:{username}")
            if any(len(self._failures.get(k, ())) >= 5 for k in keys):
                raise HTTPException(429, "Too many sign-in attempts. Try again in a minute.")
            row = db.execute("SELECT * FROM accounts WHERE username=?", (username,)).fetchone()
            digest = _hash_password(password, row["salt"] if row else self._dummy_salt)
            if not row or not row["active"] or not hmac.compare_digest(digest, row["password_hash"]):
                for k in keys:
                    if len(self._failures) < 2048 or k in self._failures:
                        self._failures.setdefault(k, deque()).append(now)
                raise HTTPException(401, "Incorrect teacher password." if legacy else "Incorrect username or password.")
            db.execute("DELETE FROM sessions WHERE expires <= ?", (now,))
            old = request.cookies.get(COOKIE)
            if old:
                db.execute("DELETE FROM sessions WHERE token=?", (self._digest(old),))
            token = secrets.token_urlsafe(32)
            db.execute("INSERT INTO sessions VALUES (?, ?, ?)", (self._digest(token), username, now + SESSION_SECONDS))
            user = self._public(row)
        response.set_cookie(COOKIE, token, max_age=SESSION_SECONDS, httponly=True,
                            secure=self.secure, samesite="strict", path="/")
        return user

    def logout(self, request: Request, response: Response):
        self.check_origin(request)
        token = request.cookies.get(COOKIE)
        if token:
            with self._connect() as db:
                db.execute("DELETE FROM sessions WHERE token=?", (self._digest(token),))
        response.delete_cookie(COOKIE, path="/", httponly=True, secure=self.secure, samesite="strict")

    def users(self):
        with self._connect() as db:
            return [self._public(row) for row in db.execute("SELECT * FROM accounts ORDER BY username")]

    def create_user(self, username, role, password):
        username = username.strip().lower()
        if not USERNAME.fullmatch(username) or username in ("teacher", "admin"):
            raise HTTPException(400, "Use 3–40 letters, numbers, dots, underscores or hyphens; admin and teacher are reserved.")
        salt = secrets.token_bytes(16)
        with self._lock, self._connect() as db:
            try:
                db.execute("INSERT INTO accounts VALUES (?, ?, ?, ?, 1, 0)",
                           (username, role, salt, _hash_password(password, salt)))
            except sqlite3.IntegrityError:
                raise HTTPException(409, "That username already exists.") from None
            return self._public(db.execute("SELECT * FROM accounts WHERE username=?", (username,)).fetchone())

    def update_user(self, actor, username, role, active, password):
        with self._lock, self._connect() as db:
            row = db.execute("SELECT * FROM accounts WHERE username=?", (username,)).fetchone()
            if not row:
                raise HTTPException(404, "Account not found.")
            if row["bootstrap"] or username == actor["username"]:
                raise HTTPException(403, "You cannot edit your own account or a managed account here.")
            salt = secrets.token_bytes(16) if password else row["salt"]
            digest = _hash_password(password, salt) if password else row["password_hash"]
            db.execute("UPDATE accounts SET role=?, active=?, salt=?, password_hash=? WHERE username=?",
                       (role, int(active), salt, digest, username))
            db.execute("DELETE FROM sessions WHERE username=?", (username,))
            return self._public(db.execute("SELECT * FROM accounts WHERE username=?", (username,)).fetchone())
