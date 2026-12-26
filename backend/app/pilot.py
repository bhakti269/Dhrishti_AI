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

from pydantic import BaseModel, Field, StrictBool, field_validator

from .schemas import Lang
from .study import COHORT, PROTOCOL, Source, Stage, plan_for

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
CREATE TABLE IF NOT EXISTS event_batches (
    attempt_id TEXT NOT NULL REFERENCES attempts(id) ON DELETE CASCADE,
    batch_id TEXT NOT NULL,
    PRIMARY KEY (attempt_id, batch_id)
);
"""


# ----- What the API takes and gives -----


class AttemptStart(BaseModel):
    learner: str = Field(pattern=LEARNER_PATTERN, description='A code like "L3". Never a name.')
    lesson_id: str = Field(max_length=40)
    lesson_revision: int | None = Field(None, ge=1, strict=True)
    condition: Literal["drishti", "table"]
    coaching: bool = True
    lang: Lang = "en"
    source: Source = "rehearsal"
    consent_confirmed: StrictBool = False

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
    batch_id: str | None = Field(None, pattern=r"^[0-9a-f-]{36}$")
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
    source: Source = "rehearsal"
    stage: Stage = "free"
    consent_confirmed: bool = False
    lesson_revision: int | None = None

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


class ParticipantProgress(BaseModel):
    learner: str
    completed: int
    marked: int
    transfer_met: bool | None


class EvidenceSummary(BaseModel):
    protocol: str = PROTOCOL
    expected_learners: int = len(COHORT)
    expected_attempts: int = len(COHORT) * 3
    enrolled: int
    completed: int
    marked: int
    paired_marked: int
    paired_baseline_correct: int
    paired_assisted_correct: int
    paired_median_seconds_delta: float | None
    transfer_assessed: int
    transfer_met: int
    target_status: Literal["pending", "met", "not_met"]
    participants: list[ParticipantProgress]


class Summary(BaseModel):
    drishti: ConditionSummary
    table: ConditionSummary
    final_task_learners: int  # learners with a marked coaching-off Drishti AI attempt
    final_task_met: int  # ... who named the stop and justified it with two readings
    evidence: EvidenceSummary
    source: Source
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
            columns = {row["name"] for row in conn.execute("PRAGMA table_info(attempts)")}
            for name, definition in {
                "source": "TEXT NOT NULL DEFAULT 'rehearsal'",
                "stage": "TEXT NOT NULL DEFAULT 'free'",
                "consent_confirmed": "INTEGER NOT NULL DEFAULT 0",
                "lesson_revision": "INTEGER",
            }.items():
                if name not in columns:
                    conn.execute(f"ALTER TABLE attempts ADD COLUMN {name} {definition}")
            conn.execute("CREATE UNIQUE INDEX IF NOT EXISTS participant_stage ON attempts(learner, stage) WHERE source = 'participant'")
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
            # A participant's three tasks are one protocol record; never retain an
            # orphaned transfer task after earlier tasks age out.
            return conn.execute(
                "DELETE FROM attempts WHERE started_at < ? OR (source = 'participant' AND learner IN "
                "(SELECT learner FROM attempts WHERE source = 'participant' AND started_at < ?))",
                (cutoff, cutoff),
            ).rowcount

    def start(self, attempt_id: str, request: AttemptStart, lesson_title: str, *, lesson_revision: int | None = None) -> Attempt | None:
        self.purge_old()
        with self._connect() as conn:
            conn.execute("BEGIN IMMEDIATE")
            if lesson_revision is not None and not conn.execute(
                "SELECT 1 FROM graphs WHERE id = ? AND status = 'LOCKED' AND revision = ?",
                (request.lesson_id, lesson_revision),
            ).fetchone():
                return None
            stage = "free"
            learner = request.learner.strip()
            if request.source == "participant":
                learner = learner.upper()
                if not request.consent_confirmed:
                    raise ValueError("Confirm participant consent before starting.")
                rows = [_to_attempt(row) for row in conn.execute(
                    "SELECT * FROM attempts WHERE source = 'participant' AND learner = ?", (learner,)
                )]
                plan = plan_for(learner, rows)
                task = plan.next_task
                if task is None:
                    raise ValueError("This participant already has an active task or completed the study.")
                if (request.lesson_id, request.condition, request.coaching) != (task.lesson_id, task.condition, task.coaching):
                    raise ValueError("Start the next assigned study task.")
                stage = task.stage
            conn.execute(
                "INSERT INTO attempts (id, learner, lesson_id, lesson_title, condition, coaching, lang, started_at, source, stage, consent_confirmed, lesson_revision)"
                " VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                (
                    attempt_id,
                    learner,
                    request.lesson_id,
                    lesson_title,
                    request.condition,
                    int(request.coaching and request.condition == "drishti"),
                    request.lang,
                    iso(self.clock()),
                    request.source, stage, int(request.source == "participant" and request.consent_confirmed), lesson_revision,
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

    def add_controls(self, attempt_id: str, events: list[Event], batch_id: str | None = None) -> None:
        with self._connect() as conn:
            conn.execute("BEGIN IMMEDIATE")
            if not conn.execute("SELECT 1 FROM attempts WHERE id = ? AND ended_at IS NULL", (attempt_id,)).fetchone():
                raise ValueError("This attempt is already finished.")
            if batch_id and not conn.execute(
                "INSERT OR IGNORE INTO event_batches VALUES (?, ?)", (attempt_id, batch_id)
            ).rowcount:
                return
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
            conn.execute("BEGIN IMMEDIATE")
            if not conn.execute("SELECT 1 FROM attempts WHERE id = ? AND ended_at IS NULL", (attempt.id,)).fetchone():
                raise ValueError("This attempt is already finished.")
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
            result = conn.execute(
                "UPDATE attempts SET ended_at = ?, final_answer = ? WHERE id = ? AND ended_at IS NULL",
                (iso(self.clock()), final_answer, attempt.id),
            )
            if result.rowcount != 1:
                raise ValueError("This attempt is already finished.")
            conn.execute("INSERT INTO events VALUES (?, ?, 'final', ?)", (attempt.id, t, final_answer))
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

    def delete_participant(self, learner: str) -> None:
        with self._connect() as conn:
            conn.execute("DELETE FROM attempts WHERE source = 'participant' AND learner = ?", (learner,))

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
        source=row["source"], stage=row["stage"], consent_confirmed=bool(row["consent_confirmed"]),
        lesson_revision=row["lesson_revision"],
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


def evidence_summary(attempts: list[Attempt]) -> EvidenceSummary:
    rows = [a for a in attempts if a.source == "participant" and a.consent_confirmed]
    progress = []
    paired = 0
    baseline_correct = assisted_correct = 0
    deltas = []
    for learner in COHORT:
        own = [a for a in rows if a.learner == learner]
        marked = {a.stage: a for a in own if a.ended_at and a.met_target is not None}
        if "baseline" in marked and "assisted" in marked:
            paired += 1
            baseline, assisted = marked["baseline"], marked["assisted"]
            baseline_correct += int(baseline.met_target)
            assisted_correct += int(assisted.met_target)
            deltas.append(assisted.seconds - baseline.seconds)
        transfer = marked.get("transfer")
        progress.append(ParticipantProgress(learner=learner,
            completed=sum(bool(a.ended_at) for a in own), marked=len(marked),
            transfer_met=transfer.met_target if transfer else None))
    count = sum(p.transfer_met is not None for p in progress)
    met = sum(p.transfer_met is True for p in progress)
    completed = sum(p.completed for p in progress)
    marked = sum(p.marked for p in progress)
    complete = count == len(COHORT) and marked == len(COHORT) * 3
    return EvidenceSummary(enrolled=len({a.learner for a in rows}), completed=completed,
        marked=marked, paired_marked=paired, paired_baseline_correct=baseline_correct,
        paired_assisted_correct=assisted_correct,
        paired_median_seconds_delta=round(statistics.median(deltas), 1) if deltas else None,
        transfer_assessed=count, transfer_met=met,
        target_status=("met" if met >= 4 else "not_met") if complete else "pending",
        participants=progress)


def summarize(attempts: list[Attempt], source: Source = "participant") -> Summary:
    evidence = evidence_summary(attempts)
    rows = [a for a in attempts if a.source == source]
    if source == "participant":
        rows = [a for a in rows if a.consent_confirmed]
        final_count, final_met = evidence.transfer_assessed, evidence.transfer_met
    else:
        # Rehearsal results are descriptive only; never included in study evidence.
        final = sorted((a for a in rows if a.condition == "drishti" and not a.coaching and a.ended_at),
                       key=lambda a: (a.started_at, a.id))
        first = {}
        for a in final:
            first.setdefault(a.learner.lower(), a)
        final_count = sum(a.met_target is not None for a in first.values())
        final_met = sum(a.met_target is True for a in first.values())
    return Summary(
        drishti=_condition([a for a in rows if a.condition == "drishti" and a.coaching]),
        table=_condition([a for a in rows if a.condition == "table"]),
        final_task_learners=final_count, final_task_met=final_met,
        source=source, evidence=evidence,
    )


CSV_COLUMNS = [
    "source", "stage", "protocol", "consent_confirmed", "lesson_id", "lesson_revision", "learner", "graph", "condition", "coaching", "language", "started_at", "seconds", "answers_sent",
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
                a.source, a.stage, PROTOCOL if a.source == "participant" else "", a.consent_confirmed,
                a.lesson_id, a.lesson_revision, a.learner, a.lesson_title, a.condition, "on" if a.coaching else "off", a.lang, a.started_at,
                a.seconds, a.answers, a.hints, a.controls, a.final_answer, a.ai_verdict,
                a.right_answer, a.two_readings, a.note,
            )
        )
    return out.getvalue()
