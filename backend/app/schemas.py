"""The graph table format (see docs/graph-table-format.md).

The same model is given to Gemini as the response schema, so the model
must answer in exactly this shape.
"""

from pydantic import BaseModel


class Axis(BaseModel):
    label: str  # the axis name as printed, e.g. "Time"
    unit: str  # e.g. "minutes", "km"
    min: float
    max: float
    tick_step: float  # the gap between labelled ticks


class Point(BaseModel):
    x: float
    y: float


class GraphTable(BaseModel):
    title: str
    x_axis: Axis
    y_axis: Axis
    points: list[Point]
    confidence_notes: str  # what was hard to read; empty when nothing was


class Flag(BaseModel):
    point: int | None  # 1-based reading number, or None for the whole graph
    message: str
    axis: str | None = None  # "x" or "y" when the flag is about one value
    # The nearest grid value. Only a suggestion: the teacher decides (Phase 3);
    # the backend never changes a value by itself.
    suggestion: float | None = None


class GraphRecord(BaseModel):
    id: str
    status: str  # NEEDS_REVIEW, EXTRACTION_FAILED (LOCKED comes in Phase 3)
    question: str
    table: GraphTable | None
    problems: list[str]  # must be fixed before the table can be locked
    warnings: list[Flag]  # the teacher should check these
    extractor: str  # "mock" or the Gemini model that read the image
    error: str | None
    created_at: str
