"""SQLite storage for uploaded graphs. SQLite is built into Python."""

import json
import sqlite3
from pathlib import Path

from .schemas import Flag, GraphRecord, GraphTable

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


class GraphStore:
    def __init__(self, db_path: Path):
        db_path.parent.mkdir(parents=True, exist_ok=True)
        self.db_path = db_path
        with self._connect() as conn:
            conn.execute(SCHEMA)

    def _connect(self) -> sqlite3.Connection:
        conn = sqlite3.connect(self.db_path)
        conn.row_factory = sqlite3.Row
        return conn

    def insert(self, record: GraphRecord, image_file: str) -> None:
        with self._connect() as conn:
            conn.execute(
                "INSERT INTO graphs (id, status, question, image_file, table_json, problems_json,"
                " warnings_json, extractor, error, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                (
                    record.id,
                    record.status,
                    record.question,
                    image_file,
                    record.table.model_dump_json() if record.table else None,
                    json.dumps(record.problems),
                    json.dumps([w.model_dump() for w in record.warnings]),
                    record.extractor,
                    record.error,
                    record.created_at,
                ),
            )

    def get(self, graph_id: str) -> tuple[GraphRecord, str] | None:
        with self._connect() as conn:
            row = conn.execute("SELECT * FROM graphs WHERE id = ?", (graph_id,)).fetchone()
        if row is None:
            return None
        return _to_record(row), row["image_file"]

    def list(self) -> list[GraphRecord]:
        with self._connect() as conn:
            rows = conn.execute("SELECT * FROM graphs ORDER BY created_at DESC").fetchall()
        return [_to_record(r) for r in rows]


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
        created_at=row["created_at"],
    )
