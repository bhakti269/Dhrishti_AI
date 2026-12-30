"""Drishti AI backend: upload a graph photo, read it into a table, check it,
let the teacher correct and lock it, and give students only locked graphs.

Run it from the backend folder:
    .venv\\Scripts\\python -m uvicorn app.main:app --reload
Then open http://127.0.0.1:8000/docs to try the endpoints.
"""

import re
import uuid
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from threading import Thread
from typing import Literal

from fastapi import Depends, FastAPI, File, Form, HTTPException, Request, UploadFile
from fastapi import Path as ApiPath
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, Response
from pydantic import BaseModel, Field

from .config import Settings, get_settings
from .db import GraphStore
from .demo import seed_demo
from .extractors import Extractor, make_extractor
from .coordinate_check import verify_image
from .extraction_pipeline import check_table as check, read_graph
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
from .study import Source, StudyPlan, plan_for
from .tutor import TOP_LEVEL, Tutor, TutorReply, TutorRequest, make_tutor
from .images import MAX_BYTES, ImageError, prepare_image, capture_image
from .capture import assess
from .schemas import (
    GraphRecord,
    Lesson,
    LessonAxis,
    PublishedLesson,
    LockRequest,
    ReviewEdit,
    RevisionRequest,
    Words,
)
from .validation import MAX_POINTS, validate_table
from .teacher_auth import TeacherAuth
from .transcription import MAX_AUDIO_BYTES, Transcriber
from .voice_intent import Intent, Sequence as VoiceSequence, VoiceRequest, VoiceRouter
from .voice import MAX_CHARS, KannadaVoice, VoiceError

GRAPH_ID_RE = re.compile(r"[0-9a-f]{32}")
GRAPH_ID = ApiPath(pattern=r"^[0-9a-f]{32}$", description="The graph's id")
ATTEMPT_ID = ApiPath(pattern=r"^[0-9a-f]{32}$", description="The attempt's id")


class TeacherLogin(BaseModel):
    password: str = Field(min_length=1, max_length=256)


class AccountLogin(TeacherLogin):
    username: str = Field(min_length=1, max_length=40)


class AccountCreate(BaseModel):
    username: str = Field(min_length=3, max_length=40)
    role: Literal["student", "teacher", "admin"]
    password: str = Field(min_length=12, max_length=256)


class AccountUpdate(BaseModel):
    role: Literal["student", "teacher", "admin"]
    active: bool
    password: str | None = Field(default=None, min_length=12, max_length=256)


class SpeechRequest(BaseModel):
    lang: Literal["kn"]
    text: str = Field(min_length=1, max_length=MAX_CHARS)


def now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def lock_blockers(record: GraphRecord) -> list[str]:
    """Why this graph cannot be locked yet (empty when it can)."""
    if record.table is None:
        return ["There is no table yet. Type the readings in first."]
    blockers = list(record.problems)
    if not record.question.strip():
        blockers.append("Add the question students should answer.")
    return blockers


def to_lesson(record: GraphRecord) -> PublishedLesson:
    """A locked graph in the sound player's format. Missing Hindi or Kannada falls back to English."""
    table = record.table

    def words(en: str, field: str) -> Words:
        return Words(en=en, hi=getattr(record.hindi, field).strip(), kn=getattr(record.kannada, field).strip())

    def axis(a, field: str) -> LessonAxis:
        return LessonAxis(label=words(a.label, field), unit=a.unit, min=a.min, max=a.max, tick_step=a.tick_step)

    return PublishedLesson(
        id=record.id,
        revision=record.revision,
        title=words(table.title, "title"),
        question=words(record.question, "question"),
        x_axis=axis(table.x_axis, "x_label"),
        y_axis=axis(table.y_axis, "y_label"),
        points=table.points,
        status=record.status,
    )


def create_app(settings: Settings, extractor: Extractor | None = None, tutor: Tutor | None = None) -> FastAPI:
    if settings.judge_mode and (settings.extractor != "mock" or settings.tutor != "offline" or settings.gemini_api_key):
        raise ValueError("Judge mode requires mock extraction, offline tutoring and no Gemini key.")
    voice = KannadaVoice(settings.voice_dir)
    transcriber = Transcriber(settings)

    @asynccontextmanager
    async def lifespan(_: FastAPI):
        # Loading the voice takes a few seconds, so do it before a student needs it.
        if voice.ready:
            Thread(target=voice.warm_up, daemon=True).start()
        yield

    app = FastAPI(title="Drishti AI backend", version="0.5.0", lifespan=lifespan)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=[o for o in settings.allowed_origins if o != "*"],
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "DELETE"],
        allow_headers=["*"],
    )

    auth = TeacherAuth(settings.teacher_password, settings.teacher_cookie_secure, settings.allowed_origins,
                       path=settings.data_dir / "accounts.db", admin_password=settings.admin_password)
    teacher_only = [Depends(auth.require_teacher)]

    @app.middleware("http")
    async def no_cache(request: Request, call_next):
        response = await call_next(request)
        if request.url.path.startswith(("/auth", "/voice", "/teacher", "/graphs", "/attempts", "/lessons", "/tutor", "/health")):
            response.headers["Cache-Control"] = "no-store"
        return response

    @app.get("/teacher/session")
    def teacher_session(request: Request):
        return {"configured": auth.configured, "authenticated": auth.authenticated(request)}

    @app.post("/teacher/login")
    def teacher_login(body: TeacherLogin, request: Request, response: Response):
        auth.login(request, response, body.password)
        return {"configured": True, "authenticated": True}

    @app.post("/teacher/logout")
    def teacher_logout(request: Request, response: Response):
        auth.logout(request, response)
        return {"configured": auth.configured, "authenticated": False}

    @app.get("/auth/session")
    def account_session(request: Request):
        return {"configured": auth.accounts_configured, "user": auth.user(request)}

    @app.post("/auth/login")
    def account_login(body: AccountLogin, request: Request, response: Response):
        user = auth.login(request, response, body.password, body.username, legacy=False)
        return {"configured": True, "user": user}

    @app.post("/auth/logout")
    def account_logout(request: Request, response: Response):
        auth.logout(request, response)
        return {"configured": auth.accounts_configured, "user": None}

    @app.get("/auth/users", dependencies=[Depends(auth.require_admin)])
    def account_list():
        return auth.users()

    @app.post("/auth/users", status_code=201, dependencies=[Depends(auth.require_admin)])
    def account_create(body: AccountCreate):
        return auth.create_user(body.username, body.role, body.password)

    @app.put("/auth/users/{username}")
    def account_update(username: str, body: AccountUpdate, actor=Depends(auth.require_admin)):
        return auth.update_user(actor, username, body.role, body.active, body.password)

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
        settings.gemini_recovery_model,
    )
    coach = tutor or make_tutor(
        settings.tutor,
        settings.gemini_api_key,
        settings.tutor_model,
        # The backup: the graph reader's model, unless the tutor already uses it.
        settings.gemini_model if settings.gemini_model != settings.tutor_model else settings.gemini_fallback_model,
    )

    def read(png: bytes, rotated_by: float) -> dict:
        source = settings.gemini_model if settings.extractor == "gemini" else settings.extractor
        return read_graph(reader, png, rotated_by, source).record_fields()

    def find(graph_id: str) -> tuple[GraphRecord, str]:
        found = store.get(graph_id)
        if found is None:
            raise HTTPException(status_code=404, detail="No graph with this id.")
        return found

    def stored_photo(image_file: str) -> bytes:
        try:
            return (settings.upload_dir / image_file).read_bytes()
        except OSError as exc:
            raise HTTPException(409, "Photo unavailable. Upload the graph again.") from exc

    def published(record: GraphRecord) -> bool:
        if record.status != "LOCKED" or not record.locked_at or lock_blockers(record):
            return False
        problems, _ = validate_table(record.table)
        return not problems

    def require_revision(record: GraphRecord, request: RevisionRequest):
        if record.revision != request.revision:
            raise HTTPException(409, "This graph changed. Reload it before continuing.")

    def save_change(record: GraphRecord, expected_status: str) -> GraphRecord:
        if not store.update(record, expected_status):
            raise HTTPException(409, "This graph changed. Reload it before continuing.")
        return record.model_copy(update={"revision": record.revision + 1})

    def find_lesson(lesson_id: str) -> Lesson:
        """A built-in sample or a LOCKED graph; anything else is 404."""
        if lesson_id in SAMPLE_LESSONS:
            return SAMPLE_LESSONS[lesson_id]
        found = store.get(lesson_id) if GRAPH_ID_RE.fullmatch(lesson_id) else None
        if found is None or not published(found[0]):
            raise HTTPException(status_code=404, detail="No lesson with this id.")
        return to_lesson(found[0])

    def find_attempt(attempt_id: str, open_only: bool = False) -> Attempt:
        attempt = pilot.get(attempt_id)
        if attempt is None:
            raise HTTPException(status_code=404, detail="No pilot attempt with this id.")
        if open_only and attempt.ended_at:
            raise HTTPException(status_code=409, detail="This attempt is already finished.")
        return attempt

    voice_router = VoiceRouter(settings)

    @app.post("/voice/intent")
    def voice_intent(request: Request, command: VoiceRequest) -> Intent | VoiceSequence:
        auth.check_origin(request)
        return voice_router.classify(command)

    @app.get("/voice/status")
    def voice_status():
        return {"mode": transcriber.mode}

    @app.post("/voice/transcribe")
    def transcribe(request: Request, file: UploadFile = File(...),
                   lang: Literal["en", "hi", "kn"] = Form(...),
                   mode: Literal["local", "cloud"] = Form("local"), commands: bool = Form(False)):
        auth.check_origin(request)
        # A restart or stale tab must never switch a local recording to cloud.
        if transcriber.mode and mode != transcriber.mode:
            raise HTTPException(409, "Speech provider changed. Review voice settings.")
        audio = file.file.read(MAX_AUDIO_BYTES + 1)
        return {"text": transcriber.transcribe(audio, (file.content_type or "").split(";")[0], lang, commands)}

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
            "judge_mode": settings.judge_mode,
            "extractor": settings.extractor,
            "model": settings.gemini_model if settings.extractor == "gemini" else None,
            "key_configured": bool(settings.gemini_api_key),
            "voices": ["kn"] if voice.ready else [],  # for browsers without one of their own
            "tutor": settings.tutor,
            "tutor_model": settings.tutor_model if settings.tutor == "gemini" else None,
        }

    # ----- Teacher -----

    def crop_region(left: int = Form(0), top: int = Form(0),
                    right: int = Form(100), bottom: int = Form(100)):
        return left, top, right, bottom

    @app.post("/graphs/quality", dependencies=teacher_only)
    def check_capture(file: UploadFile = File(...), crop=Depends(crop_region)):
        """Local-only preflight. Do not create drafts, persist images or invoke the reader."""
        try:
            return assess(capture_image(file.file.read(MAX_BYTES + 1), crop))
        except ImageError as exc:
            raise HTTPException(400, str(exc)) from exc

    @app.post("/graphs", status_code=201, dependencies=teacher_only)
    def upload_graph(
        crop=Depends(crop_region),
        quality_confirmed: bool = Form(False),
        file: UploadFile = File(..., description="A photo or scan of the graph (JPEG, PNG or WEBP)"),
        question: str = Form("", max_length=500, description="The teacher's question about the graph"),
    ) -> GraphRecord:
        """Upload a graph photo. The backend reads it into a table and checks it.

        Even when the image and proposed readings agree, a teacher must check and lock it
        before any student can hear it. If the image could not be read, the
        status is EXTRACTION_FAILED; uncertain readings need REVIEW_REQUIRED.
        The teacher can enter a supported graph manually. An UNSUPPORTED
        graph cannot be edited or locked.
        """
        data = file.file.read(MAX_BYTES + 1)
        try:
            prepared = prepare_image(data, crop)
            if prepared.quality.decision == "retake":
                raise HTTPException(422, "Retake the photo before extraction.")
            if prepared.quality.decision == "check" and not quality_confirmed:
                raise HTTPException(422, "Check the crop and confirm image quality first.")
        except ImageError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc

        graph_id = uuid.uuid4().hex
        image_file = f"{graph_id}.png"
        if prepared.before_rectification is not None:
            (settings.upload_dir / f"{graph_id}.before.png").write_bytes(prepared.before_rectification)
        (settings.upload_dir / image_file).write_bytes(prepared.png)

        record = GraphRecord(
            id=graph_id,
            question=question.strip(),
            created_at=now(),
            rotated_by=prepared.rotated_by,
            perspective_corrected=prepared.before_rectification is not None,
            **read(prepared.png, prepared.rotated_by),
        )
        store.insert(record, image_file)
        return record

    @app.get("/graphs", dependencies=teacher_only)
    def list_graphs() -> list[GraphRecord]:
        """All uploaded graphs, newest first."""
        return store.list()

    @app.get("/graphs/{graph_id}", dependencies=teacher_only)
    def get_graph(graph_id: str = GRAPH_ID) -> GraphRecord:
        return find(graph_id)[0]

    @app.get("/graphs/{graph_id}/image", dependencies=teacher_only)
    def get_graph_image(graph_id: str = GRAPH_ID, before: bool = False) -> FileResponse:
        """Use the verified coordinate frame by default. Both views respect the teacher crop."""
        record, image_file = find(graph_id)
        if before and record.perspective_corrected:
            image_file = f"{graph_id}.before.png"
        path = settings.upload_dir / image_file
        if not path.is_file():
            raise HTTPException(404, "Photo unavailable. Upload the graph again.")
        return FileResponse(path, media_type="image/png")

    @app.put("/graphs/{graph_id}", dependencies=teacher_only)
    def save_review(edit: ReviewEdit, graph_id: str = GRAPH_ID) -> GraphRecord:
        """Save the teacher's corrections. The table is checked again.

        A locked graph must be unlocked first, so students never hear a
        table that is half-way through being changed.
        """
        record, image_file = find(graph_id)
        require_revision(record, edit)
        previous_status = record.status
        if record.status == "LOCKED":
            raise HTTPException(status_code=409, detail="This graph is locked. Unlock it before changing it.")
        if record.status == "UNSUPPORTED":
            raise HTTPException(status_code=409, detail="Upload a supported single-line graph instead.")
        if len(edit.table.points) > MAX_POINTS:
            raise HTTPException(status_code=422, detail=f"A graph can have at most {MAX_POINTS} readings.")
        table, problems, warnings = check(edit.table, record.rotated_by)
        record = record.model_copy(
            update={
                "status": "NEEDS_REVIEW",
                "table": table,
                "problems": problems,
                "warnings": warnings,
                "image_check": verify_image(stored_photo(image_file), table, problems),
                "question": edit.question.strip(),
                "hindi": edit.hindi,
                "kannada": edit.kannada,
                "error": None,
            }
        )
        return save_change(record, previous_status)

    @app.post("/graphs/{graph_id}/read-again", dependencies=teacher_only)
    def read_again(request: RevisionRequest, graph_id: str = GRAPH_ID) -> GraphRecord:
        """Ask the AI to read a graph again after it failed (for example
        because Gemini was busy). The question and Hindi text are kept."""
        record, image_file = find(graph_id)
        require_revision(record, request)
        previous_status = record.status
        if record.status not in {"EXTRACTION_FAILED", "REVIEW_REQUIRED"}:
            raise HTTPException(status_code=409, detail="Only a graph that could not be read can be read again.")
        png = stored_photo(image_file)
        record = record.model_copy(update=read(png, record.rotated_by))
        return save_change(record, previous_status)

    @app.post("/graphs/{graph_id}/lock", dependencies=teacher_only)
    def lock_graph(request: LockRequest, graph_id: str = GRAPH_ID) -> GraphRecord:
        """Lock a checked graph. From now on students can hear it, and nobody
        can change it without unlocking it first."""
        record, image_file = find(graph_id)
        require_revision(record, request)
        if record.status != "NEEDS_REVIEW":
            raise HTTPException(status_code=409, detail=f"Only a graph waiting for review can be locked ({record.status}).")
        if not request.confirmed:
            raise HTTPException(status_code=400, detail="Confirm that you compared every reading with the photo.")
        if record.table is not None:  # check again: never trust a stored result
            table, problems, warnings = check(record.table, record.rotated_by)
            evidence = verify_image(stored_photo(image_file), table, problems)
            if evidence.reason == "unavailable":
                raise HTTPException(409, "Photo unavailable. Upload the graph again.")
            if record.image_check != evidence and not problems:
                raise HTTPException(status_code=409, detail="Image checks changed. Save and review the table again.")
            record = record.model_copy(update={"table": table, "problems": problems, "warnings": warnings})
        if blockers := lock_blockers(record):
            raise HTTPException(status_code=400, detail=" ".join(blockers))
        record = record.model_copy(update={"status": "LOCKED", "locked_at": now()})
        return save_change(record, "NEEDS_REVIEW")

    @app.post("/graphs/{graph_id}/unlock", dependencies=teacher_only)
    def unlock_graph(request: RevisionRequest, graph_id: str = GRAPH_ID) -> GraphRecord:
        """Take a graph away from students so it can be corrected."""
        record, _ = find(graph_id)
        require_revision(record, request)
        if record.status != "LOCKED":
            raise HTTPException(status_code=409, detail="This graph is not locked.")
        record = record.model_copy(update={"status": "NEEDS_REVIEW", "locked_at": None})
        if not store.update(record, "LOCKED"):
            raise HTTPException(409, detail="This graph changed or has an active pilot attempt. Finish or delete the attempt and reload.")
        return record.model_copy(update={"revision": record.revision + 1})

    @app.delete("/graphs/{graph_id}", status_code=204, dependencies=teacher_only)
    def delete_graph(revision: int, graph_id: str = GRAPH_ID) -> Response:
        """Delete a graph and its photo, for example a wrong upload. Pilot
        results stay: each attempt keeps its own copy of the graph's title."""
        record, image_file = find(graph_id)
        if record.status == "LOCKED":
            raise HTTPException(status_code=409, detail="This graph is locked. Unlock it before deleting it.")
        if not store.delete(graph_id, revision):
            raise HTTPException(status_code=409, detail="This graph changed. Reload it before continuing.")
        (settings.upload_dir / image_file).unlink(missing_ok=True)
        (settings.upload_dir / f"{graph_id}.before.png").unlink(missing_ok=True)
        return Response(status_code=204)

    # ----- Student -----

    @app.get("/lessons")
    def list_lessons() -> list[PublishedLesson]:
        """Teacher-locked graphs in the sound player's format, without photos or warnings."""
        return [to_lesson(r) for r in store.list(status="LOCKED") if published(r)]

    @app.get("/lessons/library")
    def list_library() -> list[Lesson]:
        """The ten reference-checked Class 9 Motion lessons shipped with the app."""
        return list(SAMPLE_LESSONS.values())

    @app.post("/tutor/turn")
    def tutor_turn(request: TutorRequest) -> TutorReply:
        """One tutor turn: judge the student's answer (or give a hint when the
        answer is empty) and reply with one guiding question or graded hint.
        A direct question (one reading, how a key works) gets a direct reply.
        Works only for locked graphs and the built-in samples. Student text
        is logged only for a recorded pilot attempt."""
        lesson = find_lesson(request.lesson_id)
        if isinstance(lesson, PublishedLesson) and request.lesson_revision != lesson.revision:
            raise HTTPException(409, detail="This graph changed. Reload it before continuing.")
        attempt = None
        if request.attempt_id:  # a pilot session: check the rules, then log the turn
            attempt = find_attempt(request.attempt_id, open_only=True)
            if attempt.lesson_id != request.lesson_id:
                raise HTTPException(status_code=409, detail="This attempt is for another graph.")
            if attempt.source == "participant" and settings.tutor != "offline":
                raise HTTPException(409, detail="Participant sessions require offline tutoring.")
            if not attempt.coaching:
                raise HTTPException(status_code=409, detail="Coaching is off for this attempt.")
            # A client cannot skip directly to the worked explanation during a
            # recorded attempt. The last hint level is stored by the server.
            request = request.model_copy(update={"level": min(attempt.hints, TOP_LEVEL)})
        reply = coach.turn(lesson, request)
        if attempt:
            try:
                pilot.add_tutor_turn(
                    attempt, request.answer.strip(), reply.verdict, reply.level, reply.source, reply.reply, reply.kind,
                    misconception=reply.misconception, evidence_status=reply.evidence_status,
                )
            except ValueError as exc:
                raise HTTPException(409, detail=str(exc)) from exc
        return reply

    # ----- Pilot study -----

    @app.get("/attempts/plan/{learner}", dependencies=teacher_only)
    def study_plan(learner: str) -> StudyPlan:
        try:
            return plan_for(learner, pilot.list())
        except ValueError as exc:
            raise HTTPException(400, detail=str(exc)) from exc

    @app.post("/attempts", status_code=201, dependencies=teacher_only)
    def start_attempt(request: AttemptStart) -> Attempt:
        """Start timing one learner on one graph. The learner is a code like
        "L3", never a name. The spoken-table condition always has coaching off."""
        if request.source == "participant":
            if settings.judge_mode:
                raise HTTPException(409, detail="Participant studies are disabled in judge demo mode.")
            if settings.tutor != "offline":
                raise HTTPException(409, detail="Participant sessions require offline tutoring.")
            if not request.consent_confirmed:
                raise HTTPException(400, detail="Confirm participant consent before starting.")
        revision = None
        if request.lesson_id in SAMPLE_LESSONS:
            lesson = SAMPLE_LESSONS[request.lesson_id]
        else:
            found = store.get(request.lesson_id) if GRAPH_ID_RE.fullmatch(request.lesson_id) else None
            if found is None or not published(found[0]):
                raise HTTPException(404, detail="No lesson with this id.")
            lesson = to_lesson(found[0])
            revision = found[0].revision
            if request.lesson_revision != revision:
                raise HTTPException(409, detail="This graph changed. Reload it before continuing.")
        try:
            attempt = pilot.start(uuid.uuid4().hex, request, lesson.title.en, lesson_revision=revision)
        except ValueError as exc:
            raise HTTPException(409, detail=str(exc)) from exc
        if attempt is None:
            raise HTTPException(409, detail="This graph changed. Reload it before continuing.")
        return attempt

    @app.post("/attempts/{attempt_id}/events")
    def log_events(batch: EventBatch, attempt_id: str = ATTEMPT_ID) -> dict:
        """Controls the learner pressed (play, step, replay ...), sent in batches."""
        attempt = find_attempt(attempt_id, open_only=True)
        if attempt.source == "participant" and batch.batch_id is None:
            raise HTTPException(400, detail="Participant event batches require a retry identifier.")
        try:
            pilot.add_controls(attempt_id, batch.events, batch.batch_id)
        except ValueError as exc:
            raise HTTPException(409, detail=str(exc)) from exc
        return {"logged": len(batch.events)}

    @app.post("/attempts/{attempt_id}/finish")
    def finish_attempt(request: FinishRequest, attempt_id: str = ATTEMPT_ID) -> Attempt:
        """Stop the clock and keep the final answer."""
        attempt = find_attempt(attempt_id)
        final_answer = request.final_answer.strip()
        if attempt.ended_at:
            if attempt.final_answer == final_answer:
                # A learner's retry must never disclose later private teacher marks.
                return attempt.model_copy(update={"right_answer": None, "two_readings": None, "note": ""})
            raise HTTPException(409, detail="This attempt is already finished.")
        if attempt.source == "participant" and not final_answer:
            raise HTTPException(400, detail="Enter a final answer or record that the learner could not answer.")
        try:
            result = pilot.finish(attempt, final_answer)
            return result.model_copy(update={"right_answer": None, "two_readings": None, "note": ""})
        except ValueError as exc:
            current = pilot.get(attempt_id)
            if current and current.ended_at and current.final_answer == final_answer:
                return current.model_copy(update={"right_answer": None, "two_readings": None, "note": ""})
            raise HTTPException(409, detail=str(exc)) from exc

    @app.get("/attempts", dependencies=teacher_only)
    def list_attempts() -> list[Attempt]:
        """Teacher: every attempt, newest first."""
        return pilot.list()

    @app.get("/attempts/summary", dependencies=teacher_only)
    def attempts_summary(source: Source = "participant") -> Summary:
        """Teacher: the pilot measures, from the teacher's marks."""
        return summarize(pilot.list(), source)

    @app.get("/attempts/export.csv", dependencies=teacher_only)
    def export_attempts(source: Source | None = None) -> Response:
        """Teacher: every attempt as a spreadsheet."""
        return Response(
            to_csv([a for a in pilot.list() if source is None or a.source == source]),
            media_type="text/csv; charset=utf-8",
            headers={"Content-Disposition": 'attachment; filename="drishti-pilot.csv"'},
        )

    @app.get("/attempts/{attempt_id}/events", dependencies=teacher_only)
    def attempt_events(attempt_id: str = ATTEMPT_ID) -> list[LoggedEvent]:
        """Teacher: everything that happened in one attempt, in order."""
        find_attempt(attempt_id)
        return pilot.events(attempt_id)

    @app.put("/attempts/{attempt_id}/mark", dependencies=teacher_only)
    def mark_attempt(mark: Mark, attempt_id: str = ATTEMPT_ID) -> Attempt:
        """Teacher: mark the final answer. This, not the tutor's feedback, is the accuracy measure."""
        attempt = find_attempt(attempt_id)
        if not attempt.ended_at:
            raise HTTPException(status_code=409, detail="The learner has not finished this attempt yet.")
        return pilot.mark(attempt_id, mark)

    @app.delete("/attempts/{attempt_id}", status_code=204, dependencies=teacher_only)
    def delete_attempt(attempt_id: str = ATTEMPT_ID) -> Response:
        attempt = find_attempt(attempt_id)
        if attempt.source == "participant":
            pilot.delete_participant(attempt.learner)
        else:
            pilot.delete(attempt_id)
        return Response(status_code=204)

    @app.post("/attempts/delete-all", dependencies=teacher_only)
    def delete_all_attempts(request: DeleteAll) -> dict:
        """Teacher: delete all pilot data, for example when the study ends."""
        if not request.confirmed:
            raise HTTPException(status_code=400, detail="Confirm that you want to delete all pilot data.")
        return {"deleted": pilot.delete_all()}

    return app


app = create_app(get_settings())
