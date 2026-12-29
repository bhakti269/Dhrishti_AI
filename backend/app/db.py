"""SQLite storage for uploaded graphs. SQLite is built into Python."""

import json
import sqlite3
from contextlib import contextmanager
from pathlib import Path

from .schemas import Flag, GraphRecord, GraphTable, TeacherText

SCHEMA = """
CREATE TABLE IF NOT EXISTS graphs (
    id            TEXT PRIMARY KEY,
    status        TEXT NOT NULL,
    question      TEXT NOT NULL DEFAULT '',
    image_file    TEXT NOT NULL,
    table_json    TEXT,
    problems_json TEXT NOT NULL DEFAULT '[]',
    warnings_json TEXT NOT NULL DEFAULT '[]',
    extractor     TEXT NOT NULL,
    error         TEXT,
    created_at    TEXT NOT NULL
)
"""

# Columns added later. An older database gets them on start.
NEW_COLUMNS = {
    "hindi_json": "TEXT NOT NULL DEFAULT '{}'",
    "rotated_by": "REAL NOT NULL DEFAULT 0",
    "locked_at": "TEXT",
    "image_check_json": "TEXT",
    "perspective_corrected": "INTEGER NOT NULL DEFAULT 0",
    "revision": "INTEGER NOT NULL DEFAULT 1",
    "kannada_json": "TEXT NOT NULL DEFAULT '{}'",
}


class GraphStore:
    def __init__(self, db_path: Path):
        db_path.parent.mkdir(parents=True, exist_ok=True)
        self.db_path = db_path
        with self._connect() as conn:
            conn.execute(SCHEMA)
            have = {row["name"] for row in conn.execute("PRAGMA table_info(graphs)")}
            for name, kind in NEW_COLUMNS.items():
                if name not in have:
                    conn.execute(f"ALTER TABLE graphs ADD COLUMN {name} {kind}")

    @contextmanager
    def _connect(self):
        conn = sqlite3.connect(self.db_path)
        conn.row_factory = sqlite3.Row
        try:
            with conn:
                yield conn
        finally:
            conn.close()

    def insert(self, record: GraphRecord, image_file: str) -> None:
        with self._connect() as conn:
            conn.execute(
                "INSERT INTO graphs (id, status, question, image_file, table_json, problems_json,"
                " warnings_json, extractor, error, created_at, hindi_json, kannada_json, rotated_by, locked_at, image_check_json, perspective_corrected)"
                " VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                (
                    record.id,
                    record.status,
                    record.question,
                    image_file,
                    *_changeable(record)[1:4],
                    record.extractor,
                    record.error,
                    record.created_at,
                    *_changeable(record)[4:7],
                    record.locked_at,
                    record.image_check.model_dump_json() if record.image_check else None,
                    record.perspective_corrected,
                ),
            )

    def update(self, record: GraphRecord, expected_status: str) -> bool:
        """Save the teacher's edits, a status change (lock or unlock) or a new reading."""
        status, table_json, problems_json, warnings_json, hindi_json, kannada_json, _ = _changeable(record)
        with self._connect() as conn:
            # Serialize with pilot start; a recorded learner must never switch revisions.
            conn.execute("BEGIN IMMEDIATE")
            if expected_status == "LOCKED" and conn.execute(
                "SELECT 1 FROM attempts WHERE lesson_id = ? AND ended_at IS NULL", (record.id,)
            ).fetchone():
                return False
            result = conn.execute(
                "UPDATE graphs SET status = ?, question = ?, table_json = ?, problems_json = ?,"
                " warnings_json = ?, hindi_json = ?, kannada_json = ?, locked_at = ?, extractor = ?, error = ?, image_check_json = ?, revision = revision + 1 WHERE id = ? AND revision = ? AND status = ?",
                (
                    status,
                    record.question,
                    table_json,
                    problems_json,
                    warnings_json,
                    hindi_json,
                    kannada_json,
                    record.locked_at,
                    record.extractor,
                    record.error,
                    record.image_check.model_dump_json() if record.image_check else None,
                    record.id,
                    record.revision,
                    expected_status,
                ),
            )
            return result.rowcount == 1

    def delete(self, graph_id: str, revision: int) -> bool:
        """Delete a graph, but only the revision the teacher saw and never a locked one."""
        with self._connect() as conn:
            result = conn.execute(
                "DELETE FROM graphs WHERE id = ? AND revision = ? AND status != 'LOCKED'", (graph_id, revision)
            )
            return result.rowcount == 1

    def get(self, graph_id: str) -> tuple[GraphRecord, str] | None:
        with self._connect() as conn:
            row = conn.execute("SELECT * FROM graphs WHERE id = ?", (graph_id,)).fetchone()
        if row is None:
            return None
        return _to_record(row), row["image_file"]

    def list(self, status: str | None = None) -> list[GraphRecord]:
        with self._connect() as conn:
            if status is None:
                rows = conn.execute("SELECT * FROM graphs ORDER BY created_at DESC").fetchall()
            else:
                rows = conn.execute(
                    "SELECT * FROM graphs WHERE status = ? ORDER BY created_at DESC", (status,)
                ).fetchall()
        return [_to_record(r) for r in rows]


def _changeable(record: GraphRecord) -> tuple:
    return (
        record.status,
        record.table.model_dump_json() if record.table else None,
        json.dumps(record.problems),
        json.dumps([w.model_dump() for w in record.warnings]),
        record.hindi.model_dump_json(),
        record.kannada.model_dump_json(),
        record.rotated_by,
    )


def _to_record(row: sqlite3.Row) -> GraphRecord:
    return GraphRecord(
        id=row["id"],
        status=row["status"],
        question=row["question"],
        table=GraphTable.model_validate_json(row["table_json"]) if row["table_json"] else None,
        problems=json.loads(row["problems_json"]),
        warnings=[Flag(**w) for w in json.loads(row["warnings_json"])],
        extractor=row["extractor"],
        error=row["error"],
        image_check=json.loads(row["image_check_json"]) if row["image_check_json"] else None,
        created_at=row["created_at"],
        hindi=TeacherText.model_validate_json(row["hindi_json"]),
        kannada=TeacherText.model_validate_json(row["kannada_json"]),
        rotated_by=row["rotated_by"],
        perspective_corrected=bool(row["perspective_corrected"]),
        locked_at=row["locked_at"],
        revision=row["revision"],
    )
