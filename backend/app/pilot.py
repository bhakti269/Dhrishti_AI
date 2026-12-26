"""Pilot logging: what the pilot study needs to measure, and nothing more.

One *attempt* is one learner answering one graph's question. It records:
- the learner's code (like "L3", never a name), the graph, the condition
  (Drishti AI or the spoken-table baseline) and whether coaching was on;
- the time from start to the final answer (server clock);
- every control pressed, every answer sent and every tutor reply;
- the final answer, and the teacher's marks for it.

The teacher marks accuracy, not the tutor: tutor feedback is shown only as a
suggestion. Attempts older than `keep_days` (90 by default) are deleted
automatically, and the teacher can delete everything when the study ends.
"""
from __future__ import annotations

import csv
import io
import json
import sqlite3
import statistics
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Literal

from pydantic import BaseModel, Field, field_validator

from .schemas import Lang

# Letters, digits, spaces and dashes. It must also contain a digit ("L3",
# "Learner 3"), so a plain name like "Ravi" is refused.
LEARNER_PATTERN = r"^[A-Za-z0-9 -]{1,20}$"
ID_PATTERN = r"^[0-9a-f]{32}$"

# Controls the student's page reports. Answers and tutor replies are logged by the backend itself.
CONTROL_KINDS = (
    "info", "play", "pause", "step", "mark_start", "mark_end", "replay",
    "speed", "lang", "voice", "contrast", "listen",
)
MAX_SECONDS = 6 * 3600

SCHEMA = """
CREATE TABLE IF NOT EXISTS attempts (
    id            TEXT PRIMARY KEY,
    learner       TEXT NOT NULL,
    lesson_id     TEXT NOT NULL,
    lesson_title  TEXT NOT NULL,
    condition     TEXT NOT NULL,
    coaching      INTEGER NOT NULL,
    lang          TEXT NOT NULL,
    started_at    TEXT NOT NULL,
    ended_at      TEXT,
    final_answer  TEXT NOT NULL DEFAULT '',
    answers       INTEGER NOT NULL DEFAULT 0,
    hints         INTEGER NOT NULL DEFAULT 0,
    controls      INTEGER NOT NULL DEFAULT 0,
    ai_verdict    TEXT,
    right_answer  INTEGER,
    two_readings  INTEGER,
    note          TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS events (
    attempt_id TEXT NOT NULL REFERENCES attempts(id) ON DELETE CASCADE,
    t_ms       INTEGER NOT NULL,
    kind       TEXT NOT NULL,
    detail     TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS events_by_attempt ON events (attempt_id);
"""


# ----- What the API takes and gives -----


class AttemptStart(BaseModel):
    learner: str = Field(pattern=LEARNER_PATTERN, description='A code like "L3". Never a name.')
    lesson_id: str = Field(max_length=40)
    lesson_revision: int | None = Field(None, ge=1, strict=True)
    condition: Literal["drishti", "table"]
    coaching: bool = True
    lang: Lang = "en"

    @field_validator("learner")
    @classmethod
    def code_not_name(cls, value: str) -> str:
        value = value.strip()
        if not any(ch.isdigit() for ch in value):
            raise ValueError('Use a learner code with a number, like "L3", never a name.')
        return value


class Event(BaseModel):
    t: int = Field(ge=0, le=MAX_SECONDS * 1000, description="Milliseconds since the attempt started")
    kind: Literal[CONTROL_KINDS]
    detail: str = Field("", max_length=40)


class EventBatch(BaseModel):
    events: list[Event] = Field(max_length=200)


class FinishRequest(BaseModel):
    final_answer: str = Field("", max_length=600)


class Mark(BaseModel):
    right_answer: bool | None = None  # named the right part of the graph
    two_readings: bool | None = None  # justified it with two readings
    note: str = Field("", max_length=500)  # e.g. which sound or instruction confused the learner


class DeleteAll(BaseModel):
    confirmed: bool = False


class Attempt(BaseModel):
    id: str
    learner: str
    lesson_id: str
    lesson_title: str
    condition: Literal["drishti", "table"]
    coaching: bool
    lang: str
    started_at: str
    ended_at: str | None
    seconds: float | None
    final_answer: str
    answers: int
    hints: int
    controls: int
    ai_verdict: str | None
    right_answer: bool | None
    two_readings: bool | None
    note: str

    @property
    def met_target(self) -> bool | None:
        if self.right_answer is None or self.two_readings is None:
            return None
        return self.right_answer and self.two_readings


class LoggedEvent(BaseModel):
    t: int
    kind: str
    detail: str


class ConditionSummary(BaseModel):
    attempts: int
    finished: int
    marked: int
    correct: int  # right part AND two readings
    median_seconds: float | None
    mean_hints: float | None


class Summary(BaseModel):
    drishti: ConditionSummary
    table: ConditionSummary
    final_task_learners: int  # learners with a marked coaching-off Drishti AI attempt
    final_task_met: int  # ... who named the stop and justified it with two readings
    target: str = "At least 4 of 5 learners name the stop and justify it using two readings (coaching off)."


# ----- Storage -----


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def iso(moment: datetime) -> str:
    return moment.isoformat(timespec="milliseconds")


class PilotStore:
    def __init__(self, db_path: Path, keep_days: int = 90, clock=utcnow):
        db_path.parent.mkdir(parents=True, exist_ok=True)
        self.db_path = db_path
        self.keep_days = keep_days
        self.clock = clock
        with self._connect() as conn:
            conn.executescript(SCHEMA)
        self.purge_old()

    def _connect(self) -> sqlite3.Connection:
        conn = sqlite3.connect(self.db_path)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys = ON")
        return conn

    def purge_old(self) -> int:
        """Delete attempts older than keep_days. Returns how many were deleted."""
        cutoff = iso(self.clock() - timedelta(days=self.keep_days))
        with self._connect() as conn:
            return conn.execute("DELETE FROM attempts WHERE started_at < ?", (cutoff,)).rowcount

    def start(self, attempt_id: str, request: AttemptStart, lesson_title: str, *, lesson_revision: int | None = None) -> Attempt | None:
        self.purge_old()
        with self._connect() as conn:
            conn.execute("BEGIN IMMEDIATE")
            if lesson_revision is not None and not conn.execute(
                "SELECT 1 FROM graphs WHERE id = ? AND status = 'LOCKED' AND revision = ?",
                (request.lesson_id, lesson_revision),
            ).fetchone():
                return None
            conn.execute(
                "INSERT INTO attempts (id, learner, lesson_id, lesson_title, condition, coaching, lang, started_at)"
                " VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
                (
                    attempt_id,
                    request.learner.strip(),
                    request.lesson_id,
                    lesson_title,
                    request.condition,
                    int(request.coaching and request.condition == "drishti"),
                    request.lang,
                    iso(self.clock()),
                ),
            )
        return self.get(attempt_id)

    def get(self, attempt_id: str) -> Attempt | None:
        with self._connect() as conn:
            row = conn.execute("SELECT * FROM attempts WHERE id = ?", (attempt_id,)).fetchone()
        return _to_attempt(row) if row else None

    def list(self) -> list[Attempt]:
        with self._connect() as conn:
            rows = conn.execute("SELECT * FROM attempts ORDER BY started_at DESC").fetchall()
        return [_to_attempt(r) for r in rows]

    def ms_since_start(self, attempt: Attempt) -> int:
        started = datetime.fromisoformat(attempt.started_at)
        return max(0, int((self.clock() - started).total_seconds() * 1000))

    def add_controls(self, attempt_id: str, events: list[Event]) -> None:
        with self._connect() as conn:
            conn.executemany(
                "INSERT INTO events (attempt_id, t_ms, kind, detail) VALUES (?, ?, ?, ?)",
                [(attempt_id, e.t, e.kind, e.detail) for e in events],
            )
            conn.execute("UPDATE attempts SET controls = controls + ? WHERE id = ?", (len(events), attempt_id))

    def add_tutor_turn(
        self, attempt: Attempt, answer: str, verdict: str | None, level: int, source: str, reply: str,
        kind: str = "tutor", *, misconception: str = "none", evidence_status: str = "not_checked",
    ) -> None:
        """Log one tutor turn: the answer, hint request or direct question, and the reply.
        A direct question ("How do I play it?") is logged, but does not count as an answer."""
        t = self.ms_since_start(attempt)
        asked = json.dumps({"verdict": verdict, "level": level, "source": source, "reply": reply,
                            "misconception": misconception, "evidence_status": evidence_status}, ensure_ascii=False)
        with self._connect() as conn:
            if kind != "tutor":
                conn.execute("INSERT INTO events VALUES (?, ?, 'question', ?)", (attempt.id, t, answer))
            elif answer:
                conn.execute("INSERT INTO events VALUES (?, ?, 'answer', ?)", (attempt.id, t, answer))
            else:
                conn.execute("INSERT INTO events VALUES (?, ?, 'hint', '')", (attempt.id, t))
            conn.execute("INSERT INTO events VALUES (?, ?, 'tutor', ?)", (attempt.id, t, asked))
            conn.execute(
                "UPDATE attempts SET answers = answers + ?, hints = MAX(hints, ?),"
                " ai_verdict = CASE WHEN ? THEN ? ELSE ai_verdict END WHERE id = ?",
                (1 if answer and kind == "tutor" else 0, level,
                 bool(answer and kind == "tutor"), verdict, attempt.id),
            )

    def finish(self, attempt: Attempt, final_answer: str) -> Attempt:
        t = self.ms_since_start(attempt)
        with self._connect() as conn:
            conn.execute("INSERT INTO events VALUES (?, ?, 'final', ?)", (attempt.id, t, final_answer))
            conn.execute(
                "UPDATE attempts SET ended_at = ?, final_answer = ? WHERE id = ?",
                (iso(self.clock()), final_answer, attempt.id),
            )
        return self.get(attempt.id)

    def mark(self, attempt_id: str, mark: Mark) -> Attempt:
        def flag(value: bool | None) -> int | None:
            return None if value is None else int(value)

        with self._connect() as conn:
            conn.execute(
                "UPDATE attempts SET right_answer = ?, two_readings = ?, note = ? WHERE id = ?",
                (flag(mark.right_answer), flag(mark.two_readings), mark.note.strip(), attempt_id),
            )
        return self.get(attempt_id)

    def events(self, attempt_id: str) -> list[LoggedEvent]:
        with self._connect() as conn:
            rows = conn.execute(
                "SELECT t_ms, kind, detail FROM events WHERE attempt_id = ? ORDER BY t_ms, rowid", (attempt_id,)
            ).fetchall()
        return [LoggedEvent(t=r["t_ms"], kind=r["kind"], detail=r["detail"]) for r in rows]

    def delete(self, attempt_id: str) -> None:
        with self._connect() as conn:
            conn.execute("DELETE FROM attempts WHERE id = ?", (attempt_id,))

    def delete_all(self) -> int:
        with self._connect() as conn:
            conn.execute("DELETE FROM events")
            return conn.execute("DELETE FROM attempts").rowcount


def _to_attempt(row: sqlite3.Row) -> Attempt:
    seconds = None
    if row["ended_at"]:
        delta = datetime.fromisoformat(row["ended_at"]) - datetime.fromisoformat(row["started_at"])
        seconds = round(delta.total_seconds(), 1)

    def flag(value: int | None) -> bool | None:
        return None if value is None else bool(value)

    return Attempt(
        id=row["id"],
        learner=row["learner"],
        lesson_id=row["lesson_id"],
        lesson_title=row["lesson_title"],
        condition=row["condition"],
        coaching=bool(row["coaching"]),
        lang=row["lang"],
        started_at=row["started_at"],
        ended_at=row["ended_at"],
        seconds=seconds,
        final_answer=row["final_answer"],
        answers=row["answers"],
        hints=row["hints"],
        controls=row["controls"],
        ai_verdict=row["ai_verdict"],
        right_answer=flag(row["right_answer"]),
        two_readings=flag(row["two_readings"]),
        note=row["note"],
    )


# ----- Results -----


def _condition(attempts: list[Attempt]) -> ConditionSummary:
    finished = [a for a in attempts if a.ended_at]
    marked = [a for a in finished if a.met_target is not None]
    return ConditionSummary(
        attempts=len(attempts),
        finished=len(finished),
        marked=len(marked),
        correct=sum(1 for a in marked if a.met_target),
        median_seconds=round(statistics.median(a.seconds for a in finished), 1) if finished else None,
        mean_hints=round(statistics.mean(a.hints for a in finished), 2) if finished else None,
    )


def summarize(attempts: list[Attempt]) -> Summary:
    final = [a for a in attempts if a.condition == "drishti" and not a.coaching and a.met_target is not None]
    learners: dict[str, bool] = {}
    for a in final:  # a learner meets the target if any of their final-task attempts does
        learners[a.learner.lower()] = learners.get(a.learner.lower(), False) or bool(a.met_target)
    return Summary(
        drishti=_condition([a for a in attempts if a.condition == "drishti" and a.coaching]),
        table=_condition([a for a in attempts if a.condition == "table"]),
        final_task_learners=len(learners),
        final_task_met=sum(learners.values()),
    )


CSV_COLUMNS = [
    "learner", "graph", "condition", "coaching", "language", "started_at", "seconds", "answers_sent",
    "hints", "controls_used", "final_answer", "ai_verdict", "right_answer", "two_readings", "note",
]


def _cell(value) -> str:
    """Spreadsheets run cells that start with = + - @ as formulas; quote them."""
    text = "" if value is None else str(value)
    return "'" + text if text[:1] in ("=", "+", "-", "@", "\t", "\r") else text


def to_csv(attempts: list[Attempt]) -> str:
    out = io.StringIO()
    writer = csv.writer(out)
    writer.writerow(CSV_COLUMNS)
    for a in attempts:
        writer.writerow(
            _cell(v)
            for v in (
                a.learner, a.lesson_title, a.condition, "on" if a.coaching else "off", a.lang, a.started_at,
                a.seconds, a.answers, a.hints, a.controls, a.final_answer, a.ai_verdict,
                a.right_answer, a.two_readings, a.note,
            )
        )
    return out.getvalue()
