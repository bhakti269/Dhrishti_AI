"""Facts about a locked graph, worked out by plain code (no AI).

The tutor gets these facts in its prompt instead of doing the maths itself,
and deterministic tutoring uses the same verified data.
The same rules live in frontend/src/lib/sonify.js (detectSegments,
contrastVersion) so the sound and the tutor never disagree.
"""

import re
import math
from dataclasses import dataclass
from decimal import Decimal

from .schemas import Lesson, Point

# Singular names for "km per minute".
SINGULAR = {"minutes": "minute", "seconds": "second", "hours": "hour"}


@dataclass
class Segment:
    from_x: float
    to_x: float
    from_y: float
    to_y: float

    @property
    def rate(self) -> float:
        return (self.to_y - self.from_y) / (self.to_x - self.from_x)

    @property
    def kind(self) -> str:
        if self.to_y == self.from_y:
            return "flat"
        return "rising" if self.rate > 0 else "falling"


def segments(points: list[Point]) -> list[Segment]:
    return [Segment(a.x, b.x, a.y, b.y) for a, b in zip(points, points[1:])]


def is_constant_rate(points: list[Point]) -> bool:
    rates = [s.rate for s in segments(points)]
    return bool(rates) and all(math.isclose(r, rates[0], rel_tol=1e-5, abs_tol=0) for r in rates)


def contrast_available(points: list[Point]) -> bool:
    """A steady-speed version only makes sense for a line that never goes
    down, ends higher than it starts, and is not steady already."""
    ys = [p.y for p in points]
    never_down = all(b >= a for a, b in zip(ys, ys[1:]))
    return len(points) >= 3 and never_down and ys[-1] > ys[0] and not is_constant_rate(points)


def contrast_version(points: list[Point]) -> list[Point]:
    """The same start and end, but moving at one steady speed the whole time."""
    first, last = points[0], points[-1]
    rate = (last.y - first.y) / (last.x - first.x)
    return [Point(x=p.x, y=round(first.y + rate * (p.x - first.x), 6)) for p in points]


def fmt(n: float) -> str:
    # Do not round stored coordinates: a fractional reading is still a reading.
    if n == 0:
        return "0"
    out = format(Decimal(str(n)), "f")
    return out.rstrip("0").rstrip(".") if "." in out else out


def fmt_rate(n: float) -> str:
    """Compact approximate rate, without rounding a small nonzero rate to zero."""
    return fmt(float(f"{n:.6g}"))


def change(a: float, b: float) -> str:
    return fmt(float(abs(Decimal(str(b)) - Decimal(str(a)))))


def rate_unit(lesson: Lesson) -> str:
    x_unit = lesson.x_axis.unit
    return f"{lesson.y_axis.unit} per {SINGULAR.get(x_unit, x_unit)}"


def facts(lesson: Lesson) -> str:
    """The facts in plain English, for the tutor's prompt."""
    xa, ya = lesson.x_axis, lesson.y_axis
    lines = []
    for s in segments(lesson.points):
        span = f"From {fmt(s.from_x)} to {fmt(s.to_x)} {xa.unit}"
        if s.kind == "flat":
            lines.append(f"- {span}: {ya.label.en.lower()} stays at {fmt(s.from_y)} {ya.unit} (flat: steady note).")
        else:
            direction = "rises" if s.kind == "rising" else "falls"
            lines.append(
                f"- {span}: {ya.label.en.lower()} {direction} from {fmt(s.from_y)} to {fmt(s.to_y)} {ya.unit} "
                f"(change {change(s.from_y, s.to_y)} {ya.unit} in {change(s.from_x, s.to_x)} {xa.unit}; "
                f"rate {fmt_rate(abs(s.rate))} {rate_unit(lesson)}; note goes {'up' if s.kind == 'rising' else 'down'})."
            )
    if contrast_available(lesson.points):
        steady = contrast_version(lesson.points)
        rate = (steady[-1].y - steady[0].y) / (steady[-1].x - steady[0].x)
        lines.append(
            f"- A steady-speed version to compare is available: same start and end, rate {fmt_rate(rate)} "
            f"{rate_unit(lesson)} all the time, so its note rises evenly and never stays level."
        )
    else:
        lines.append("- No steady-speed comparison is available for this graph.")
    return "\n".join(lines)


def allowed_numbers(lesson: Lesson) -> set[float]:
    """Numbers for diagnostic/test checks; not a semantic answer validator."""
    nums: set[float] = {1, 2}  # "one reading", "two readings"
    for a in (lesson.x_axis, lesson.y_axis):
        nums |= {a.min, a.max, a.tick_step}
    pts = lesson.points
    for p in pts:
        nums |= {p.x, p.y}
    # Neighbouring readings and the whole graph only (for regression tests).
    pairs = list(zip(pts, pts[1:])) + [(pts[0], pts[-1])]
    for a, b in pairs:
        dx, dy = b.x - a.x, b.y - a.y
        nums |= {abs(dx), abs(dy)}
        nums |= {round(abs(dy / dx), d) for d in (0, 1, 2, 3)} | {float(fmt_rate(abs(dy / dx)))}
    if contrast_available(pts):
        nums |= {p.y for p in contrast_version(pts)}
    return nums


def matched_readings(lesson: Lesson, text: str) -> str:
    """Diagnostic summary of explicitly paired readings, not a verdict."""
    from .grounding import parse_evidence, same

    e = parse_evidence(lesson, text)
    pairs = [
        f"({fmt(x)}, {fmt(y)}): " + (
            "verified" if any(same(p.x, x) and same(p.y, y) for p in lesson.points) else "not a stored reading"
        ) for x, y in e.readings
    ]
    if e.foreign_units:
        pairs.append("uses units other than the graph units")
    return "; ".join(pairs) if pairs else "No unambiguous coordinate pairs with units."


INDIAN_DIGITS = str.maketrans("०१२३४५६७८९೦೧೨೩೪೫೬೭೮೯", "0123456789" * 2)
NUMBER = re.compile(r"(?<![\d.])[-+]?\d+(?:\.\d+)?")  # "4,7" is a list, not 4.7


def numbers_in(text: str) -> list[float]:
    found = NUMBER.findall(text.translate(INDIAN_DIGITS).replace("−", "-"))
    return [float(n) for n in found]


def foreign_numbers(text: str, allowed: set[float]) -> list[float]:
    """Numbers in `text` that are not in `allowed` (with a tiny tolerance)."""
    return [n for n in numbers_in(text) if not any(abs(n - a) < 1e-6 for a in allowed)]
