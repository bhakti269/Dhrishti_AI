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


@dataclass
class Settings:
    gemini_api_key: str = ""
    gemini_model: str = DEFAULT_MODEL
    gemini_fallback_model: str = DEFAULT_FALLBACK_MODEL
    extractor: str = "mock"  # "gemini" or "mock"
    data_dir: Path = BACKEND_DIR / "data"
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
    return Settings(
        gemini_api_key=key,
        gemini_model=os.environ.get("GEMINI_MODEL", DEFAULT_MODEL),
        gemini_fallback_model=os.environ.get("GEMINI_FALLBACK_MODEL", DEFAULT_FALLBACK_MODEL),
        extractor=extractor,
        data_dir=Path(os.environ.get("DRISHTI_DATA_DIR", BACKEND_DIR / "data")),
    )
