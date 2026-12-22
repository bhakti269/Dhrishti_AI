"""Read every graph photo in a folder with Gemini and show a short report.

Put your textbook photos in backend\\my-photos (that folder is kept out of
git), then run from the backend folder:
    .venv\\Scripts\\python scripts\\try_folder.py
    .venv\\Scripts\\python scripts\\try_folder.py path\\to\\folder
    .venv\\Scripts\\python scripts\\try_folder.py path\\to\\folder 7   (start at the 7th photo)

Each photo uses one request of your Gemini free quota, so at most
MAX_PHOTOS are read per run. It never prints the key.
"""

import json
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


def score(points, truth) -> str:
    """How many true readings were read correctly. x must be within 1% of the
    x range (so years like 1992 must be exact); y within 1% of the largest
    value counts as correct, and within 3% as close."""
    xs = [x for x, _ in truth]
    tol_x = 0.01 * (max(xs) - min(xs)) or 0.01
    top = max(abs(y) for _, y in truth) or 1

    def count(share):
        return sum(
            any(abs(p.x - tx) <= tol_x and abs(p.y - ty) <= share * top for p in points) for tx, ty in truth
        )

    hits, close = count(0.01), count(0.03)
    extra = len(points) - close
    text = f"{hits} of {len(truth)} correct"
    if close > hits:
        text += f", {close - hits} more close"
    return text + (f", {extra} extra or wrong" if extra > 0 else "")


def main() -> int:
    folder = Path(sys.argv[1]) if len(sys.argv) > 1 else BACKEND / "my-photos"
    start = int(sys.argv[2]) if len(sys.argv) > 2 else 1
    settings = get_settings()
    if not settings.gemini_api_key:
        print("No GEMINI_API_KEY in backend/.env")
        return 1
    photos = sorted(p for p in folder.glob("*") if p.suffix.lower() in IMAGE_TYPES)
    if not photos:
        print(f"No JPEG, PNG or WEBP photos in {folder}")
        return 1
    total = len(photos)
    photos = photos[start - 1 : start - 1 + MAX_PHOTOS]
    if total > len(photos):
        end = start - 1 + len(photos)
        print(f"{total} photos found; reading numbers {start} to {end} to save your free quota.")
        if end < total:
            print(f"Next time add {end + 1} after the folder to read the next ones.")

    answers_file = folder / "answers.json"
    answers = json.loads(answers_file.read_text(encoding="utf-8")) if answers_file.exists() else {}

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
        detail = f"{len(table.points)} readings, {len(problems)} problems, {len(warnings)} warnings"
        if path.name in answers:
            truth = [tuple(p) for p in answers[path.name]]
            print("True:     " + "  ".join(f"({x:g}, {y:g})" for x, y in truth))
            detail = f"{score(table.points, truth)}; " + detail
        summary.append((path.name, state, detail))

    print("\n===== Summary" + ("" if answers else " (compare each table with the photo yourself)"))
    for name, state, detail in summary:
        print(f"  {state:8} {name}: {detail}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
