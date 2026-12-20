"""Drishti AI backend: upload a graph photo, read it into a table, check it,
let the teacher correct and lock it, and give students only locked graphs.

Run it from the backend folder:
    .venv\\Scripts\\python -m uvicorn app.main:app --reload
Then open http://127.0.0.1:8000/docs to try the endpoints.
"""

import uuid
from datetime import datetime, timezone

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi import Path as ApiPath
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse

from .config import Settings, get_settings
from .db import GraphStore
from .extractors import ExtractionError, Extractor, make_extractor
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


def create_app(settings: Settings, extractor: Extractor | None = None) -> FastAPI:
    app = FastAPI(title="Drishti AI backend", version="0.3.0")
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

        table, problems, warnings, error = None, [], [], None
        try:
            raw, source = reader.extract(prepared.png)
            table, problems, warnings = check(raw, prepared.rotated_by)
            status = "NEEDS_REVIEW"
        except ExtractionError as exc:
            source = settings.gemini_model if settings.extractor == "gemini" else settings.extractor
            status, error = "EXTRACTION_FAILED", str(exc)

        record = GraphRecord(
            id=graph_id,
            status=status,
            question=question.strip(),
            table=table,
            problems=problems,
            warnings=warnings,
            extractor=source,
            error=error,
            created_at=now(),
            rotated_by=prepared.rotated_by,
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

    return app


app = create_app(get_settings())
