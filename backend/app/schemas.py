"""The graph table format (see docs/graph-table-format.md).

The same model is given to Gemini as the response schema, so the model
must answer in exactly this shape.
"""

from pydantic import BaseModel, Field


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


class HindiText(BaseModel):
    """Hindi versions the teacher types on the review screen. Empty means "use English"."""

    title: str = Field("", max_length=200)
    question: str = Field("", max_length=500)
    x_label: str = Field("", max_length=100)
    y_label: str = Field("", max_length=100)


class GraphRecord(BaseModel):
    id: str
    # NEEDS_REVIEW: waiting for the teacher. LOCKED: checked; students can hear it.
    # EXTRACTION_FAILED: the image could not be read.
    status: str
    question: str
    table: GraphTable | None
    problems: list[str]  # must be fixed before the table can be locked
    warnings: list[Flag]  # the teacher should check these
    extractor: str  # "mock" or the Gemini model that read the image
    error: str | None
    created_at: str
    hindi: HindiText = HindiText()
    rotated_by: float = 0.0  # degrees the photo was turned to straighten it
    locked_at: str | None = None


class ReviewEdit(BaseModel):
    """What the teacher saves from the review screen."""

    table: GraphTable
    question: str = Field(max_length=500)
    hindi: HindiText = HindiText()


class LockRequest(BaseModel):
    confirmed: bool  # "I compared every reading with the photo"


# What students receive: locked graphs only, in the sound player's format.


class Bilingual(BaseModel):
    en: str
    hi: str


class LessonAxis(BaseModel):
    label: Bilingual
    unit: str
    min: float
    max: float
    tick_step: float


class Lesson(BaseModel):
    id: str
    title: Bilingual
    question: Bilingual
    x_axis: LessonAxis
    y_axis: LessonAxis
    points: list[Point]
    status: str
