"""Read one graph image with Gemini and show the table and the checks.

Use it to see how well the model reads your textbook photos:
    .venv\\Scripts\\python scripts\\try_extraction.py path\\to\\photo.jpg

It uses one request of your Gemini free quota per run. It never prints the key.
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.config import get_settings  # noqa: E402
from app.extractors import ExtractionError, GeminiExtractor  # noqa: E402
from app.images import ImageError, prepare_image  # noqa: E402
from app.validation import normalize_table, tilt_flag, validate_table  # noqa: E402


def main() -> int:
    if len(sys.argv) != 2:
        print(__doc__)
        return 2
    settings = get_settings()
    if not settings.gemini_api_key:
        print("No GEMINI_API_KEY in backend/.env")
        return 1
    try:
        prepared = prepare_image(Path(sys.argv[1]).read_bytes())
        reader = GeminiExtractor(settings.gemini_api_key, settings.gemini_model, settings.gemini_fallback_model)
        raw, model = reader.extract(prepared.png)
    except (OSError, ImageError, ExtractionError) as exc:
        print(f"Failed: {exc}")
        return 1

    table = normalize_table(raw)
    problems, warnings = validate_table(table)
    if flag := tilt_flag(prepared.rotated_by):
        warnings.insert(0, flag)
    print(f"Model:  {model}")
    print(f"Title:  {table.title}")
    for name, axis in (("x", table.x_axis), ("y", table.y_axis)):
        print(f"{name} axis: {axis.label} ({axis.unit}), {axis.min:g} to {axis.max:g}, step {axis.tick_step:g}")
    print("Readings:")
    for i, p in enumerate(table.points, start=1):
        print(f"  {i}. x = {p.x:g}, y = {p.y:g}")
    print("Problems:", problems or "none")
    print("Warnings:", [w.message for w in warnings] or "none")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
