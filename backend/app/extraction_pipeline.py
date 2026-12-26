"""Shared production and benchmark extraction path (no storage or network of its own)."""
import logging
from dataclasses import dataclass

from .extractors import ExtractionError, Extractor, UncertainGraph, UnsupportedGraph
from .schemas import Flag, GraphTable
from .validation import normalize_table, tilt_flag, validate_table

log = logging.getLogger("drishti")


def check_table(table: GraphTable, rotated_by: float) -> tuple[GraphTable, list[str], list[Flag]]:
    table = normalize_table(table)
    problems, warnings = validate_table(table)
    if flag := tilt_flag(rotated_by):
        warnings.insert(0, flag)
    return table, problems, warnings


@dataclass
class ExtractionOutcome:
    status: str
    table: GraphTable | None
    problems: list[str]
    warnings: list[Flag]
    extractor: str
    error: str | None = None
    failure_code: str | None = None

    @property
    def decision(self) -> str:
        return {"NEEDS_REVIEW": "extract", "REVIEW_REQUIRED": "review",
                "UNSUPPORTED": "reject", "EXTRACTION_FAILED": "error"}[self.status]

    def record_fields(self) -> dict:
        return {key: getattr(self, key) for key in
                ("status", "table", "problems", "warnings", "extractor", "error")}


def read_graph(reader: Extractor, png: bytes, rotated_by: float, source: str) -> ExtractionOutcome:
    try:
        raw, source = reader.extract(png)
        table, problems, warnings = check_table(raw, rotated_by)
        return ExtractionOutcome("NEEDS_REVIEW", table, problems, warnings, source)
    except ExtractionError as exc:
        status = ("UNSUPPORTED" if isinstance(exc, UnsupportedGraph) else
                  "REVIEW_REQUIRED" if isinstance(exc, UncertainGraph) else "EXTRACTION_FAILED")
        return ExtractionOutcome(status, None, [], [], exc.model or source, str(exc), exc.code)
    except Exception:
        log.exception("Unexpected error while reading a graph")
        return ExtractionOutcome("EXTRACTION_FAILED", None, [], [], source,
                                 "Something unexpected went wrong while reading the graph. Please try again.", "unexpected")
