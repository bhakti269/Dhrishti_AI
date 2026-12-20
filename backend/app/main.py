"""Drishti AI backend: upload a graph photo, read it into a table, check it,
let the teacher correct and lock it, and give students only locked graphs.

Run it from the backend folder:
    .venv\\Scripts\\python -m uvicorn app.main:app --reload
Then open http://127.0.0.1:8000/docs to try the endpoints.
"""

import logging
import re
import uuid
from datetime import datetime, timezone

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi import Path as ApiPath
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse

from .config import Settings, get_settings
from .db import GraphStore
from .extractors import ExtractionError, Extractor, make_extractor
from .samples import SAMPLE_LESSONS
from .tutor import Tutor, TutorReply, TutorRequest, make_tutor
from .images import MAX_BYTES, ImageError, prepare_image
from .schemas import (
    Bilingual,
    Flag,
    GraphRecord,
    GraphTable,
    Lesson,
    LessonAxis,
    LockRequest,
    ReviewEdit,
)
from .validation import normalize_table, tilt_flag, validate_table

log = logging.getLogger("drishti")
GRAPH_ID_RE = re.compile(r"[0-9a-f]{32}")
GRAPH_ID = ApiPath(pattern=r"^[0-9a-f]{32}$", description="The graph's id")
MAX_POINTS = 100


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
    """A locked graph in the sound player's format. Missing Hindi falls back to English."""
    table, hi = record.table, record.hindi

    def both(en: str, hindi: str) -> Bilingual:
        return Bilingual(en=en, hi=hindi.strip() or en)

    def axis(a, hindi_label: str) -> LessonAxis:
        return LessonAxis(label=both(a.label, hindi_label), unit=a.unit, min=a.min, max=a.max, tick_step=a.tick_step)

    return Lesson(
        id=record.id,
        title=both(table.title, hi.title),
        question=both(record.question, hi.question),
        x_axis=axis(table.x_axis, hi.x_label),
        y_axis=axis(table.y_axis, hi.y_label),
        points=table.points,
        status=record.status,
    )


def create_app(settings: Settings, extractor: Extractor | None = None, tutor: Tutor | None = None) -> FastAPI:
    app = FastAPI(title="Drishti AI backend", version="0.4.0")
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.allowed_origins,
        allow_methods=["GET", "POST", "PUT"],
        allow_headers=["*"],
    )

    settings.upload_dir.mkdir(parents=True, exist_ok=True)
    store = GraphStore(settings.db_path)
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
        settings.gemini_fallback_model,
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

    @app.get("/health")
    def health() -> dict:
        """Is the backend up, and which extractor does it use? (Never shows the key.)"""
        return {
            "status": "ok",
            "extractor": settings.extractor,
            "model": settings.gemini_model if settings.extractor == "gemini" else None,
            "key_configured": bool(settings.gemini_api_key),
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
        """Locked graphs only, in the sound player's format. This is the only
        way a table reaches a student: no photo, no warnings, nothing unchecked."""
        return [to_lesson(r) for r in store.list(status="LOCKED")]

    @app.post("/tutor/turn")
    def tutor_turn(request: TutorRequest) -> TutorReply:
        """One tutor turn: judge the student's answer (or give a hint when the
        answer is empty) and reply with one guiding question or graded hint.
        Works only for locked graphs and the built-in samples. Nothing about
        the student is stored."""
        lesson = SAMPLE_LESSONS.get(request.lesson_id)
        if lesson is None:
            found = store.get(request.lesson_id) if GRAPH_ID_RE.fullmatch(request.lesson_id) else None
            if found is None or found[0].status != "LOCKED":
                raise HTTPException(status_code=404, detail="No lesson with this id.")
            lesson = to_lesson(found[0])
        return coach.turn(lesson, request)

    return app


app = create_app(get_settings())
