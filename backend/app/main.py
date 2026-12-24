"""Drishti AI backend: upload a graph photo, read it into a table, check it,
let the teacher correct and lock it, and give students only locked graphs.

Run it from the backend folder:
    .venv\\Scripts\\python -m uvicorn app.main:app --reload
Then open http://127.0.0.1:8000/docs to try the endpoints.
"""

import logging
import re
import uuid
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from threading import Thread
from typing import Literal

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi import Path as ApiPath
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, Response
from pydantic import BaseModel, Field

from .config import Settings, get_settings
from .db import GraphStore
from .demo import seed_demo
from .extractors import ExtractionError, Extractor, make_extractor
from .pilot import (
    Attempt,
    AttemptStart,
    DeleteAll,
    EventBatch,
    FinishRequest,
    LoggedEvent,
    Mark,
    PilotStore,
    Summary,
    summarize,
    to_csv,
)
from .samples import SAMPLE_LESSONS
from .tutor import Tutor, TutorReply, TutorRequest, make_tutor
from .images import MAX_BYTES, ImageError, prepare_image
from .schemas import (
    Flag,
    GraphRecord,
    GraphTable,
    Lesson,
    LessonAxis,
    LockRequest,
    ReviewEdit,
    Words,
)
from .validation import normalize_table, tilt_flag, validate_table
from .voice import MAX_CHARS, KannadaVoice, VoiceError

log = logging.getLogger("drishti")
GRAPH_ID_RE = re.compile(r"[0-9a-f]{32}")
GRAPH_ID = ApiPath(pattern=r"^[0-9a-f]{32}$", description="The graph's id")
ATTEMPT_ID = ApiPath(pattern=r"^[0-9a-f]{32}$", description="The attempt's id")
MAX_POINTS = 100


class SpeechRequest(BaseModel):
    lang: Literal["kn"]
    text: str = Field(min_length=1, max_length=MAX_CHARS)


def now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def check(table: GraphTable, rotated_by: float) -> tuple[GraphTable, list[str], list[Flag]]:
    """Tidy a table and run the plain-rule checks on it."""
    table = normalize_table(table)
    problems, warnings = validate_table(table)
    if flag := tilt_flag(rotated_by):
        warnings.insert(0, flag)
    return table, problems, warnings


def lock_blockers(record: GraphRecord) -> list[str]:
    """Why this graph cannot be locked yet (empty when it can)."""
    if record.table is None:
        return ["There is no table yet. Type the readings in first."]
    blockers = list(record.problems)
    if not record.question.strip():
        blockers.append("Add the question students should answer.")
    return blockers


def to_lesson(record: GraphRecord) -> Lesson:
    """A locked graph in the sound player's format. Missing Hindi or Kannada falls back to English."""
    table = record.table

    def words(en: str, field: str) -> Words:
        return Words(en=en, hi=getattr(record.hindi, field).strip(), kn=getattr(record.kannada, field).strip())

    def axis(a, field: str) -> LessonAxis:
        return LessonAxis(label=words(a.label, field), unit=a.unit, min=a.min, max=a.max, tick_step=a.tick_step)

    return Lesson(
        id=record.id,
        title=words(table.title, "title"),
        question=words(record.question, "question"),
        x_axis=axis(table.x_axis, "x_label"),
        y_axis=axis(table.y_axis, "y_label"),
        points=table.points,
        status=record.status,
    )


def create_app(settings: Settings, extractor: Extractor | None = None, tutor: Tutor | None = None) -> FastAPI:
    voice = KannadaVoice(settings.voice_dir)

    @asynccontextmanager
    async def lifespan(_: FastAPI):
        # Loading the voice takes a few seconds, so do it before a student needs it.
        if voice.ready:
            Thread(target=voice.warm_up, daemon=True).start()
        yield

    app = FastAPI(title="Drishti AI backend", version="0.5.0", lifespan=lifespan)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.allowed_origins,
        allow_methods=["GET", "POST", "PUT", "DELETE"],
        allow_headers=["*"],
    )

    if settings.seed_demo:
        seed_demo(settings)
    settings.upload_dir.mkdir(parents=True, exist_ok=True)
    store = GraphStore(settings.db_path)
    pilot = PilotStore(settings.db_path, settings.keep_days)
    reader = extractor or make_extractor(
        settings.extractor,
        settings.gemini_api_key,
        settings.gemini_model,
        settings.gemini_fallback_model,
    )
    coach = tutor or make_tutor(
        settings.tutor,
        settings.gemini_api_key,
        settings.tutor_model,
        # The backup: the graph reader's model, unless the tutor already uses it.
        settings.gemini_model if settings.gemini_model != settings.tutor_model else settings.gemini_fallback_model,
    )

    def read(png: bytes, rotated_by: float) -> dict:
        """Ask the extractor to read a cleaned image. Never raises: a failure
        becomes status EXTRACTION_FAILED with the reason in `error`."""
        source = settings.gemini_model if settings.extractor == "gemini" else settings.extractor
        failed = {"status": "EXTRACTION_FAILED", "table": None, "problems": [], "warnings": [], "extractor": source}
        try:
            raw, source = reader.extract(png)
        except ExtractionError as exc:
            return failed | {"error": str(exc)}
        except Exception:  # a bug or an error we did not expect: never crash the upload
            log.exception("Unexpected error while reading a graph")
            return failed | {"error": "Something unexpected went wrong while reading the graph. Please try again."}
        table, problems, warnings = check(raw, rotated_by)
        return {"status": "NEEDS_REVIEW", "table": table, "problems": problems, "warnings": warnings,
                "extractor": source, "error": None}

    def find(graph_id: str) -> tuple[GraphRecord, str]:
        found = store.get(graph_id)
        if found is None:
            raise HTTPException(status_code=404, detail="No graph with this id.")
        return found

    def find_lesson(lesson_id: str) -> Lesson:
        """A built-in sample or a LOCKED graph; anything else is 404."""
        if lesson_id in SAMPLE_LESSONS:
            return SAMPLE_LESSONS[lesson_id]
        found = store.get(lesson_id) if GRAPH_ID_RE.fullmatch(lesson_id) else None
        if found is None or found[0].status != "LOCKED":
            raise HTTPException(status_code=404, detail="No lesson with this id.")
        return to_lesson(found[0])

    def find_attempt(attempt_id: str, open_only: bool = False) -> Attempt:
        attempt = pilot.get(attempt_id)
        if attempt is None:
            raise HTTPException(status_code=404, detail="No pilot attempt with this id.")
        if open_only and attempt.ended_at:
            raise HTTPException(status_code=409, detail="This attempt is already finished.")
        return attempt

    @app.post("/speech")
    def speech(request: SpeechRequest) -> Response:
        """A text spoken in Kannada, as a WAV file. Made on this computer."""
        if not voice.ready:
            raise HTTPException(status_code=503, detail="The Kannada voice is not set up.")
        try:
            return Response(voice.speak(request.text), media_type="audio/wav")
        except VoiceError as exc:
            raise HTTPException(status_code=503, detail=str(exc)) from exc

    @app.get("/health")
    def health() -> dict:
        """Is the backend up, and which extractor does it use? (Never shows the key.)"""
        return {
            "status": "ok",
            "extractor": settings.extractor,
            "model": settings.gemini_model if settings.extractor == "gemini" else None,
            "key_configured": bool(settings.gemini_api_key),
            "voices": ["kn"] if voice.ready else [],  # for browsers without one of their own
            "tutor": settings.tutor,
            "tutor_model": settings.tutor_model if settings.tutor == "gemini" else None,
        }

    # ----- Teacher -----

    @app.post("/graphs", status_code=201)
    def upload_graph(
        file: UploadFile = File(..., description="A photo or scan of the graph (JPEG, PNG or WEBP)"),
        question: str = Form("", max_length=500, description="The teacher's question about the graph"),
    ) -> GraphRecord:
        """Upload a graph photo. The backend reads it into a table and checks it.

        The result has status NEEDS_REVIEW: a teacher must check and lock it
        before any student can hear it. If the image could not be read, the
        status is EXTRACTION_FAILED and `error` says why; the teacher can
        still type the table in by hand.
        """
        data = file.file.read(MAX_BYTES + 1)
        try:
            prepared = prepare_image(data)
        except ImageError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc

        graph_id = uuid.uuid4().hex
        image_file = f"{graph_id}.png"
        (settings.upload_dir / image_file).write_bytes(prepared.png)

        record = GraphRecord(
            id=graph_id,
            question=question.strip(),
            created_at=now(),
            rotated_by=prepared.rotated_by,
            **read(prepared.png, prepared.rotated_by),
        )
        store.insert(record, image_file)
        return record

    @app.get("/graphs")
    def list_graphs() -> list[GraphRecord]:
        """All uploaded graphs, newest first."""
        return store.list()

    @app.get("/graphs/{graph_id}")
    def get_graph(graph_id: str = GRAPH_ID) -> GraphRecord:
        return find(graph_id)[0]

    @app.get("/graphs/{graph_id}/image")
    def get_graph_image(graph_id: str = GRAPH_ID) -> FileResponse:
        """The cleaned image, so the teacher can compare it with the table."""
        return FileResponse(settings.upload_dir / find(graph_id)[1], media_type="image/png")

    @app.put("/graphs/{graph_id}")
    def save_review(edit: ReviewEdit, graph_id: str = GRAPH_ID) -> GraphRecord:
        """Save the teacher's corrections. The table is checked again.

        A locked graph must be unlocked first, so students never hear a
        table that is half-way through being changed.
        """
        record, _ = find(graph_id)
        if record.status == "LOCKED":
            raise HTTPException(status_code=409, detail="This graph is locked. Unlock it before changing it.")
        if len(edit.table.points) > MAX_POINTS:
            raise HTTPException(status_code=422, detail=f"A graph can have at most {MAX_POINTS} readings.")
        table, problems, warnings = check(edit.table, record.rotated_by)
        record = record.model_copy(
            update={
                "status": "NEEDS_REVIEW",
                "table": table,
                "problems": problems,
                "warnings": warnings,
                "question": edit.question.strip(),
                "hindi": edit.hindi,
                "kannada": edit.kannada,
                "error": None,
            }
        )
        store.update(record)
        return record

    @app.post("/graphs/{graph_id}/read-again")
    def read_again(graph_id: str = GRAPH_ID) -> GraphRecord:
        """Ask the AI to read a graph again after it failed (for example
        because Gemini was busy). The question and Hindi text are kept."""
        record, image_file = find(graph_id)
        if record.status != "EXTRACTION_FAILED":
            raise HTTPException(status_code=409, detail="Only a graph that could not be read can be read again.")
        png = (settings.upload_dir / image_file).read_bytes()
        record = record.model_copy(update=read(png, record.rotated_by))
        store.update(record)
        return record

    @app.post("/graphs/{graph_id}/lock")
    def lock_graph(request: LockRequest, graph_id: str = GRAPH_ID) -> GraphRecord:
        """Lock a checked graph. From now on students can hear it, and nobody
        can change it without unlocking it first."""
        record, _ = find(graph_id)
        if record.status != "NEEDS_REVIEW":
            raise HTTPException(status_code=409, detail=f"Only a graph waiting for review can be locked ({record.status}).")
        if not request.confirmed:
            raise HTTPException(status_code=400, detail="Confirm that you compared every reading with the photo.")
        if record.table is not None:  # check again: never trust a stored result
            table, problems, warnings = check(record.table, record.rotated_by)
            record = record.model_copy(update={"table": table, "problems": problems, "warnings": warnings})
        if blockers := lock_blockers(record):
            raise HTTPException(status_code=400, detail=" ".join(blockers))
        record = record.model_copy(update={"status": "LOCKED", "locked_at": now()})
        store.update(record)
        return record

    @app.post("/graphs/{graph_id}/unlock")
    def unlock_graph(graph_id: str = GRAPH_ID) -> GraphRecord:
        """Take a graph away from students so it can be corrected."""
        record, _ = find(graph_id)
        if record.status != "LOCKED":
            raise HTTPException(status_code=409, detail="This graph is not locked.")
        record = record.model_copy(update={"status": "NEEDS_REVIEW", "locked_at": None})
        store.update(record)
        return record

    # ----- Student -----

    @app.get("/lessons")
    def list_lessons() -> list[Lesson]:
        """Teacher-locked graphs in the sound player's format, without photos or warnings."""
        return [to_lesson(r) for r in store.list(status="LOCKED")]

    @app.get("/lessons/library")
    def list_library() -> list[Lesson]:
        """The ten reference-checked Class 9 Motion lessons shipped with the app."""
        return list(SAMPLE_LESSONS.values())

    @app.post("/tutor/turn")
    def tutor_turn(request: TutorRequest) -> TutorReply:
        """One tutor turn: judge the student's answer (or give a hint when the
        answer is empty) and reply with one guiding question or graded hint.
        A direct question (one reading, how a key works) gets a direct reply.
        Works only for locked graphs and the built-in samples. Nothing about
        the student is stored."""
        lesson = find_lesson(request.lesson_id)
        attempt = None
        if request.attempt_id:  # a pilot session: check the rules, then log the turn
            attempt = find_attempt(request.attempt_id, open_only=True)
            if attempt.lesson_id != request.lesson_id:
                raise HTTPException(status_code=409, detail="This attempt is for another graph.")
            if not attempt.coaching:
                raise HTTPException(status_code=409, detail="Coaching is off for this attempt.")
        reply = coach.turn(lesson, request)
        if attempt:
            pilot.add_tutor_turn(
                attempt, request.answer.strip(), reply.verdict, reply.level, reply.source, reply.reply, reply.kind
            )
        return reply

    # ----- Pilot study -----

    @app.post("/attempts", status_code=201)
    def start_attempt(request: AttemptStart) -> Attempt:
        """Start timing one learner on one graph. The learner is a code like
        "L3", never a name. The spoken-table condition always has coaching off."""
        lesson = find_lesson(request.lesson_id)
        return pilot.start(uuid.uuid4().hex, request, lesson.title.en)

    @app.post("/attempts/{attempt_id}/events")
    def log_events(batch: EventBatch, attempt_id: str = ATTEMPT_ID) -> dict:
        """Controls the learner pressed (play, step, replay ...), sent in batches."""
        find_attempt(attempt_id, open_only=True)
        pilot.add_controls(attempt_id, batch.events)
        return {"logged": len(batch.events)}

    @app.post("/attempts/{attempt_id}/finish")
    def finish_attempt(request: FinishRequest, attempt_id: str = ATTEMPT_ID) -> Attempt:
        """Stop the clock and keep the final answer."""
        attempt = find_attempt(attempt_id, open_only=True)
        return pilot.finish(attempt, request.final_answer.strip())

    @app.get("/attempts")
    def list_attempts() -> list[Attempt]:
        """Teacher: every attempt, newest first."""
        return pilot.list()

    @app.get("/attempts/summary")
    def attempts_summary() -> Summary:
        """Teacher: the pilot measures, from the teacher's marks."""
        return summarize(pilot.list())

    @app.get("/attempts/export.csv")
    def export_attempts() -> Response:
        """Teacher: every attempt as a spreadsheet."""
        return Response(
            to_csv(pilot.list()),
            media_type="text/csv; charset=utf-8",
            headers={"Content-Disposition": 'attachment; filename="drishti-pilot.csv"'},
        )

    @app.get("/attempts/{attempt_id}/events")
    def attempt_events(attempt_id: str = ATTEMPT_ID) -> list[LoggedEvent]:
        """Teacher: everything that happened in one attempt, in order."""
        find_attempt(attempt_id)
        return pilot.events(attempt_id)

    @app.put("/attempts/{attempt_id}/mark")
    def mark_attempt(mark: Mark, attempt_id: str = ATTEMPT_ID) -> Attempt:
        """Teacher: mark the final answer. This, not the AI's verdict, is the accuracy measure."""
        attempt = find_attempt(attempt_id)
        if not attempt.ended_at:
            raise HTTPException(status_code=409, detail="The learner has not finished this attempt yet.")
        return pilot.mark(attempt_id, mark)

    @app.delete("/attempts/{attempt_id}", status_code=204)
    def delete_attempt(attempt_id: str = ATTEMPT_ID) -> Response:
        find_attempt(attempt_id)
        pilot.delete(attempt_id)
        return Response(status_code=204)

    @app.post("/attempts/delete-all")
    def delete_all_attempts(request: DeleteAll) -> dict:
        """Teacher: delete all pilot data, for example when the study ends."""
        if not request.confirmed:
            raise HTTPException(status_code=400, detail="Confirm that you want to delete all pilot data.")
        return {"deleted": pilot.delete_all()}

    return app


app = create_app(get_settings())
