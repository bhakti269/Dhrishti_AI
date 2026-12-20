"""Read every graph photo in a folder with Gemini and show a short report.

Put your textbook photos in backend\\my-photos (that folder is kept out of
git), then run from the backend folder:
    .venv\\Scripts\\python scripts\\try_folder.py
    .venv\\Scripts\\python scripts\\try_folder.py path\\to\\folder

Each photo uses one request of your Gemini free quota, so at most
MAX_PHOTOS are read per run. It never prints the key.
"""

import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.config import get_settings  # noqa: E402
from app.extractors import ExtractionError, GeminiExtractor  # noqa: E402
from app.images import ImageError, prepare_image  # noqa: E402
from app.validation import normalize_table, tilt_flag, validate_table  # noqa: E402

BACKEND = Path(__file__).resolve().parent.parent
MAX_PHOTOS = 6
PAUSE_SECONDS = 5  # be gentle with the free tier between requests
IMAGE_TYPES = {".jpg", ".jpeg", ".png", ".webp"}


def main() -> int:
    folder = Path(sys.argv[1]) if len(sys.argv) > 1 else BACKEND / "my-photos"
    settings = get_settings()
    if not settings.gemini_api_key:
        print("No GEMINI_API_KEY in backend/.env")
        return 1
    photos = sorted(p for p in folder.glob("*") if p.suffix.lower() in IMAGE_TYPES)
    if not photos:
        print(f"No JPEG, PNG or WEBP photos in {folder}")
        return 1
    if len(photos) > MAX_PHOTOS:
        print(f"{len(photos)} photos found; reading the first {MAX_PHOTOS} to save your free quota.")
        photos = photos[:MAX_PHOTOS]

    reader = GeminiExtractor(settings.gemini_api_key, settings.gemini_model, settings.gemini_fallback_model)
    summary = []
    for n, path in enumerate(photos):
        if n:
            time.sleep(PAUSE_SECONDS)
        print(f"\n===== {path.name}")
        try:
            prepared = prepare_image(path.read_bytes())
            raw, model = reader.extract(prepared.png)
        except (OSError, ImageError, ExtractionError) as exc:
            print(f"Failed: {exc}")
            summary.append((path.name, "FAILED", str(exc)[:60]))
            continue

        table = normalize_table(raw)
        problems, warnings = validate_table(table)
        if flag := tilt_flag(prepared.rotated_by):
            warnings.insert(0, flag)
        print(f"Model:  {model}")
        print(f"Title:  {table.title}")
        for name, axis in (("x", table.x_axis), ("y", table.y_axis)):
            print(f"{name} axis: {axis.label} ({axis.unit}), {axis.min:g} to {axis.max:g}, step {axis.tick_step:g}")
        print("Readings: " + "  ".join(f"({p.x:g}, {p.y:g})" for p in table.points))
        for p in problems:
            print(f"  PROBLEM: {p}")
        for w in warnings:
            print(f"  warning: {w.message}")
        state = "PROBLEMS" if problems else ("CHECK" if warnings else "CLEAN")
        summary.append((path.name, state, f"{len(table.points)} readings, {len(problems)} problems, {len(warnings)} warnings"))

    print("\n===== Summary (compare each table with the photo yourself)")
    for name, state, detail in summary:
        print(f"  {state:8} {name}: {detail}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
