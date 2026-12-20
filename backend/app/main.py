"""Drishti AI backend: upload a graph photo, read it into a table, check it.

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
from .schemas import GraphRecord
from .validation import normalize_table, tilt_flag, validate_table

GRAPH_ID = ApiPath(pattern=r"^[0-9a-f]{32}$", description="The graph's id")


def create_app(settings: Settings, extractor: Extractor | None = None) -> FastAPI:
    app = FastAPI(title="Drishti AI backend", version="0.2.0")
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.allowed_origins,
        allow_methods=["GET", "POST"],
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

    @app.get("/health")
    def health() -> dict:
        """Is the backend up, and which extractor does it use? (Never shows the key.)"""
        return {
            "status": "ok",
            "extractor": settings.extractor,
            "model": settings.gemini_model if settings.extractor == "gemini" else None,
            "key_configured": bool(settings.gemini_api_key),
        }

    @app.post("/graphs", status_code=201)
    def upload_graph(
        file: UploadFile = File(..., description="A photo or scan of the graph (JPEG, PNG or WEBP)"),
        question: str = Form("", max_length=500, description="The teacher's question about the graph"),
    ) -> GraphRecord:
        """Upload a graph photo. The backend reads it into a table and checks it.

        The result has status NEEDS_REVIEW: a teacher must check it before
        any student can hear it (Phase 3). If the image could not be read,
        the status is EXTRACTION_FAILED and `error` says why.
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
            table = normalize_table(raw)
            problems, warnings = validate_table(table)
            if flag := tilt_flag(prepared.rotated_by):
                warnings.insert(0, flag)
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
            created_at=datetime.now(timezone.utc).isoformat(timespec="seconds"),
        )
        store.insert(record, image_file)
        return record

    @app.get("/graphs")
    def list_graphs() -> list[GraphRecord]:
        """All uploaded graphs, newest first."""
        return store.list()

    @app.get("/graphs/{graph_id}")
    def get_graph(graph_id: str = GRAPH_ID) -> GraphRecord:
        found = store.get(graph_id)
        if found is None:
            raise HTTPException(status_code=404, detail="No graph with this id.")
        return found[0]

    @app.get("/graphs/{graph_id}/image")
    def get_graph_image(graph_id: str = GRAPH_ID) -> FileResponse:
        """The cleaned image, so the teacher can compare it with the table."""
        found = store.get(graph_id)
        if found is None:
            raise HTTPException(status_code=404, detail="No graph with this id.")
        return FileResponse(settings.upload_dir / found[1], media_type="image/png")

    return app


app = create_app(get_settings())
