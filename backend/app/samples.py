"""The shared Class 9 Motion lesson library, also shipped with the frontend.

The checked-in tables are reference-checked and immutable at runtime.
Teacher-uploaded lessons continue through the separate review/lock process.
"""

import json
from pathlib import Path

from .schemas import Lesson

CATALOG_PATH = Path(__file__).resolve().parents[2] / "shared" / "motion-lessons.json"

def load_library() -> dict[str, Lesson]:
    lessons = [Lesson.model_validate(row) for row in json.loads(CATALOG_PATH.read_text(encoding="utf-8"))]
    catalog = {lesson.id: lesson for lesson in lessons}
    if len(catalog) != len(lessons) or any(lesson.status != "LOCKED" for lesson in lessons):
        raise ValueError("The Motion library must contain unique, locked lessons.")
    return catalog


SAMPLE_LESSONS = load_library()
