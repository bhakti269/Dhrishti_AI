"""Initialize a new runtime with the two previously teacher-locked examples.

Only graph records and their bundled images are copied, never pilot data.
Existing databases (including an intentionally empty one) are left alone.
"""

import json
import shutil
from tempfile import TemporaryDirectory
from pathlib import Path

from .config import BACKEND_DIR, Settings
from .db import GraphStore
from .schemas import GraphRecord
from .validation import validate_table


def seed_demo(settings: Settings) -> None:
    if settings.db_path.exists():
        return

    records = [
        GraphRecord.model_validate(record)
        for record in json.loads((BACKEND_DIR / "demo" / "graphs.json").read_text(encoding="utf-8"))
    ]
    settings.upload_dir.mkdir(parents=True, exist_ok=True)
    # Publish the database only after every record and image is ready.
    with TemporaryDirectory(dir=settings.data_dir) as directory:
        database = Path(directory) / "drishti.db"
        store = GraphStore(database)
        for record in records:
            if (
                record.status != "LOCKED"
                or record.table is None
                or record.problems
                or validate_table(record.table)[0]
                or not record.question.strip()
                or not record.locked_at
            ):
                raise ValueError(f"Invalid bundled demo graph: {record.id}")
            image = f"{record.id}.png"
            shutil.copyfile(BACKEND_DIR / "data" / "uploads" / image, settings.upload_dir / image)
            store.insert(record, image)
        database.replace(settings.db_path)
