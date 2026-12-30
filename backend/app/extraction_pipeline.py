"""Shared production and benchmark extraction path (no storage or network of its own)."""
import logging
from dataclasses import dataclass

from .coordinate_check import image_evidence, reconstruct
from .extractors import ExtractionError, Extractor, UncertainGraph, UnsupportedGraph
from .schemas import Flag, GraphTable, ImageCheck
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
    image_check: ImageCheck | None = None
    original_table: GraphTable | None = None

    @property
    def decision(self) -> str:
        return {"NEEDS_REVIEW": "extract", "REVIEW_REQUIRED": "review",
                "UNSUPPORTED": "reject", "EXTRACTION_FAILED": "error"}[self.status]

    def record_fields(self) -> dict:
        return {key: getattr(self, key) for key in
                ("status", "table", "problems", "warnings", "extractor", "error", "image_check")}


def checked_outcome(raw: GraphTable, png: bytes, rotated_by: float, source: str) -> ExtractionOutcome:
    return _checked(raw, png, rotated_by, source)[0]


def _checked(raw, png, rotated_by, source):
    table, problems, warnings = check_table(raw, rotated_by)
    evidence, grid = image_evidence(png, table, problems)
    aligned = evidence.state == "aligned"
    return ExtractionOutcome("NEEDS_REVIEW" if aligned else "REVIEW_REQUIRED",
                             table, problems, warnings, source, image_check=evidence,
                             failure_code=None if aligned else f"image_{evidence.reason}"), grid


def read_graph(reader: Extractor, png: bytes, rotated_by: float, source: str) -> ExtractionOutcome:
    try:
        raw, source = reader.extract(png)
        initial, grid = _checked(raw, png, rotated_by, source)
        if initial.image_check.reason == "unjoined":
            # Clear dots with no line anywhere between them: a scatter plot, not a journey.
            raise UnsupportedGraph("The points on this graph are not joined by a line. "
                                   "Please upload a graph with one line.", source, "unjoined")
        if initial.image_check.reason == "markers":
            proposal = reconstruct(initial.table, initial.image_check, grid)
            if proposal is not None:
                refined = checked_outcome(proposal, png, rotated_by, source)
                if refined.decision == "extract":
                    refined.original_table = initial.table
                    for i, (before, after) in enumerate(zip(initial.table.points, proposal.points), 1):
                        for axis in ("x", "y"):
                            old, new = getattr(before, axis), getattr(after, axis)
                            if old != new:
                                refined.warnings.append(Flag(
                                    point=i, axis=axis,
                                    message=f"Grid adjustment for {axis} from {old} to {new}. Verify on the photo."
                                ))
                    return refined
        return initial
    except ExtractionError as exc:
        status = ("UNSUPPORTED" if isinstance(exc, UnsupportedGraph) else
                  "REVIEW_REQUIRED" if isinstance(exc, UncertainGraph) else "EXTRACTION_FAILED")
        return ExtractionOutcome(status, None, [], [], exc.model or source, str(exc), exc.code)
    except Exception:
        log.exception("Unexpected error while reading a graph")
        return ExtractionOutcome("EXTRACTION_FAILED", None, [], [], source,
                                 "Something unexpected went wrong while reading the graph. Please try again.", "unexpected")
