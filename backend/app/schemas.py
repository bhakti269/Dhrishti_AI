"""The graph table format (see docs/graph-table-format.md).

The table is nested in Gemini's classification response schema. The
backend validates the same table shape for manual review and extraction.
"""

from typing import Literal

from pydantic import BaseModel, Field, FiniteFloat, StrictBool, model_validator

Lang = Literal["en", "hi", "kn"]  # English, Hindi, Kannada


class Axis(BaseModel):
    label: str  # the axis name as printed, e.g. "Time"
    unit: str  # e.g. "minutes", "km"
    min: FiniteFloat
    max: FiniteFloat
    tick_step: FiniteFloat  # the gap between labelled ticks


class Point(BaseModel):
    x: FiniteFloat
    y: FiniteFloat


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


class TeacherText(BaseModel):
    """Hindi or Kannada text the teacher types on the review screen. Empty means "use English"."""

    title: str = Field("", max_length=200)
    question: str = Field("", max_length=500)
    x_label: str = Field("", max_length=100)
    y_label: str = Field("", max_length=100)


class ImageCheck(BaseModel):
    """Pixel evidence for the saved normalized table, never sent to learners."""
    state: Literal["aligned", "suspicious", "unverified"]
    reason: Literal["markers", "grid", "scale", "ambiguous", "unjoined", "invalid", "unavailable"]
    bounds: tuple[int, int, int, int] | None = None  # left, top, right, bottom
    grid_intervals: tuple[int, int] | None = None
    markers: list[tuple[int, int]] = Field(default_factory=list)
    unmatched_rows: list[int] = Field(default_factory=list)  # one-based
    extra_markers: int = 0


class GraphRecord(BaseModel):
    perspective_corrected: bool = False
    image_check: ImageCheck | None = None
    id: str
    # NEEDS_REVIEW: waiting for the teacher. LOCKED: checked; students can hear it.
    # EXTRACTION_FAILED: technical failure; REVIEW_REQUIRED: uncertain image;
    # UNSUPPORTED: the player cannot represent this graph.
    status: str
    question: str
    table: GraphTable | None
    problems: list[str]  # must be fixed before the table can be locked
    warnings: list[Flag]  # the teacher should check these
    extractor: str  # "mock" or the Gemini model that read the image
    error: str | None
    created_at: str
    hindi: TeacherText = TeacherText()
    kannada: TeacherText = TeacherText()
    rotated_by: float = 0.0  # degrees the photo was turned to straighten it
    locked_at: str | None = None
    revision: int = Field(1, ge=1)


class RevisionRequest(BaseModel):
    revision: int = Field(ge=1, strict=True)


class ReviewEdit(RevisionRequest):
    """What the teacher saves from the review screen."""

    table: GraphTable
    question: str = Field(max_length=500)
    hindi: TeacherText = TeacherText()
    kannada: TeacherText = TeacherText()


class LockRequest(RevisionRequest):
    confirmed: StrictBool  # "I compared every reading with the photo"


# What students receive: locked graphs only, in the sound player's format.


class Words(BaseModel):
    """One text in every language of the student page."""

    en: str
    hi: str
    kn: str = ""

    @model_validator(mode="after")
    def _fall_back_to_english(self):
        self.hi = self.hi or self.en
        self.kn = self.kn or self.en
        return self

    def say(self, lang: Lang) -> str:
        return getattr(self, lang)


class LessonAxis(BaseModel):
    label: Words
    unit: str
    min: FiniteFloat
    max: FiniteFloat
    tick_step: FiniteFloat


class Lesson(BaseModel):
    id: str
    title: Words
    question: Words
    x_axis: LessonAxis
    y_axis: LessonAxis
    points: list[Point]
    status: str


class PublishedLesson(Lesson):
    """A teacher-published snapshot; built-in lessons remain immutable."""

    revision: int = Field(ge=1)
