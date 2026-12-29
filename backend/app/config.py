"""Settings, read from environment variables and backend/.env.

The API key is only ever read here and passed to the Gemini client.
It is never logged, returned by the API or written to the database.
"""

import os
from dataclasses import dataclass, field
from pathlib import Path

from dotenv import load_dotenv

BACKEND_DIR = Path(__file__).resolve().parent.parent

# Newest Flash model at the time of writing; change it in backend/.env.
DEFAULT_MODEL = "gemini-3.8-flash"
# Used once if the main model's free-tier limit is used up.
DEFAULT_FALLBACK_MODEL = "gemini-3.5-flash-lite"
# A student is waiting for the tutor, so it asks the quick model first.
DEFAULT_TUTOR_MODEL = "gemini-3.5-flash-lite"


@dataclass
class Settings:
    gemini_api_key: str = ""
    gemini_model: str = DEFAULT_MODEL
    gemini_fallback_model: str = DEFAULT_FALLBACK_MODEL
    gemini_recovery_model: str = "gemini-3.1-flash-lite"
    tutor_model: str = DEFAULT_TUTOR_MODEL  # the graph reader's model is its backup
    extractor: str = "mock"  # "gemini" or "mock"
    tutor: str = "offline"  # "gemini" or "offline" (local evidence checks and hints)
    data_dir: Path = BACKEND_DIR / ".runtime" / "local"
    seed_demo: bool = False
    judge_mode: bool = False
    voice_dir: Path = BACKEND_DIR / "voices" / "kannada"  # optional, see voice.py
    keep_days: int = 90  # pilot logs older than this are deleted automatically
    teacher_password: str = field(default="", repr=False)
    admin_password: str = field(default="", repr=False)
    stt_model_dir: Path | None = None
    stt_cloud: bool = False
    teacher_cookie_secure: bool = False
    allowed_origins: list[str] = field(
        default_factory=lambda: ["http://localhost:5173", "http://127.0.0.1:5173"]
    )

    @property
    def db_path(self) -> Path:
        return self.data_dir / "drishti.db"

    @property
    def upload_dir(self) -> Path:
        return self.data_dir / "uploads"


def get_settings() -> Settings:
    load_dotenv(BACKEND_DIR / ".env")
    key = os.environ.get("GEMINI_API_KEY", "").strip()
    # Use Gemini when a key is set, unless DRISHTI_EXTRACTOR says otherwise.
    extractor = os.environ.get("DRISHTI_EXTRACTOR", "gemini" if key else "mock")
    # The tutor may send ambiguous latest answer text to Gemini for classification.
    # On the free tier Google may use it: switch the key to the paid tier,
    # or set DRISHTI_TUTOR=offline, before real students use it.
    tutor = os.environ.get("DRISHTI_TUTOR", "gemini" if key else "offline")
    return Settings(
        gemini_api_key=key,
        gemini_model=os.environ.get("GEMINI_MODEL", DEFAULT_MODEL),
        gemini_fallback_model=os.environ.get("GEMINI_FALLBACK_MODEL", DEFAULT_FALLBACK_MODEL),
        gemini_recovery_model=os.environ.get("GEMINI_RECOVERY_MODEL", "gemini-3.1-flash-lite").strip(),
        tutor_model=os.environ.get("GEMINI_TUTOR_MODEL", DEFAULT_TUTOR_MODEL),
        extractor=extractor,
        tutor=tutor,
        keep_days=int(os.environ.get("DRISHTI_KEEP_DAYS", "90")),
        data_dir=Path(os.environ.get("DRISHTI_DATA_DIR", BACKEND_DIR / ".runtime" / "local")),
        teacher_password=(os.environ.get("DRISHTI_TEACHER_PASSWORD") or os.environ.get("DRISHTI_TEMP_TEACHER_PASSWORD", "")),
        admin_password=(os.environ.get("DRISHTI_ADMIN_PASSWORD") or os.environ.get("DRISHTI_TEMP_ADMIN_PASSWORD", "")),
        stt_model_dir=Path(os.environ["DRISHTI_STT_MODEL_DIR"]) if os.environ.get("DRISHTI_STT_MODEL_DIR") else BACKEND_DIR / "voices" / "whisper-tiny",
        stt_cloud=os.environ.get("DRISHTI_STT_CLOUD", "0") == "1",
        teacher_cookie_secure=os.environ.get("DRISHTI_TEACHER_COOKIE_SECURE", "0") == "1",
        allowed_origins=[origin.strip() for origin in os.environ.get(
            "DRISHTI_ALLOWED_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173"
        ).split(",") if origin.strip()],
        judge_mode=os.environ.get("DRISHTI_JUDGE_MODE", "0") == "1",
        seed_demo=os.environ.get("DRISHTI_SEED_DEMO", "0") == "1",
    )
