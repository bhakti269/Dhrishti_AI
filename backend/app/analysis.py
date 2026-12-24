"""Facts about a locked graph, worked out by plain code (no AI).

The tutor gets these facts in its prompt instead of doing the maths itself,
and the backend uses them to check every number the tutor says.
The same rules live in frontend/src/lib/sonify.js (detectSegments,
contrastVersion) so the sound and the tutor never disagree.
"""

import re
from dataclasses import dataclass
from itertools import combinations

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
        if abs(self.rate) < 1e-9:
            return "flat"
        return "rising" if self.rate > 0 else "falling"


def segments(points: list[Point]) -> list[Segment]:
    return [Segment(a.x, b.x, a.y, b.y) for a, b in zip(points, points[1:])]


def is_constant_rate(points: list[Point]) -> bool:
    rates = [s.rate for s in segments(points)]
    return all(abs(r - rates[0]) < 1e-6 for r in rates)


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
    return f"{round(n, 2):g}"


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
            change = "rises" if s.kind == "rising" else "falls"
            lines.append(
                f"- {span}: {ya.label.en.lower()} {change} from {fmt(s.from_y)} to {fmt(s.to_y)} {ya.unit} "
                f"(change {fmt(abs(s.to_y - s.from_y))} {ya.unit} in {fmt(s.to_x - s.from_x)} {xa.unit}; "
                f"rate {fmt(abs(s.rate))} {rate_unit(lesson)}; note goes {'up' if s.kind == 'rising' else 'down'})."
            )
    if contrast_available(lesson.points):
        steady = contrast_version(lesson.points)
        rate = (steady[-1].y - steady[0].y) / (steady[-1].x - steady[0].x)
        lines.append(
            f"- A steady-speed version to compare is available: same start and end, rate {fmt(rate)} "
            f"{rate_unit(lesson)} all the time, so its note rises evenly and never stays level."
        )
    else:
        lines.append("- No steady-speed comparison is available for this graph.")
    return "\n".join(lines)


def allowed_numbers(lesson: Lesson) -> set[float]:
    """Every number the tutor may say: readings, axes, and what code worked out."""
    nums: set[float] = {1, 2}  # "one reading", "two readings"
    for a in (lesson.x_axis, lesson.y_axis):
        nums |= {a.min, a.max, a.tick_step}
    pts = lesson.points
    for p in pts:
        nums |= {p.x, p.y}
    # Neighbouring readings and the whole graph only. Allowing every pair of
    # readings would allow almost any small number (7 - 2 = 5, 9 - 4 = 5 ...).
    pairs = list(zip(pts, pts[1:])) + [(pts[0], pts[-1])]
    for a, b in pairs:
        dx, dy = b.x - a.x, b.y - a.y
        nums |= {abs(dx), abs(dy)}
        nums |= {round(abs(dy / dx), d) for d in (0, 1, 2, 3)}
    if contrast_available(pts):
        nums |= {p.y for p in contrast_version(pts)}
    return {round(n, 6) for n in nums}


def matched_readings(lesson: Lesson, text: str) -> str:
    """Which readings the student's answer mentions, worked out by code, so the
    tutor does not have to find numbers in the answer itself."""
    said = numbers_in(text)
    if not said:
        return "The answer contains no numbers."
    xa, ya = lesson.x_axis, lesson.y_axis
    xs = sorted({p.x for p in lesson.points if p.x in said})
    ys = sorted({p.y for p in lesson.points if p.y in said})
    other = [n for n in said if n not in xs and n not in ys]
    parts = [
        f"times that are readings: {', '.join(fmt(x) for x in xs) or 'none'} {xa.unit}",
        f"values that are readings: {', '.join(fmt(y) for y in ys) or 'none'} {ya.unit}",
    ]
    if other:
        parts.append(f"other numbers (not readings): {', '.join(fmt(n) for n in other)}")
    check = "The answer mentions " + "; ".join(parts) + "."
    if is_constant_rate(lesson.points):
        # One steady rate: any two correct readings are evidence for the whole graph.
        pairs = [Segment(a.x, b.x, a.y, b.y) for a, b in combinations(lesson.points, 2)]
        if _parts_with_evidence(pairs, said):
            check += (
                " The rate is the same everywhere in this graph, and the answer gives two correct readings: that is "
                "complete evidence for the whole graph, so an answer that also says it changed or moved steadily is correct."
            )
        return check
    for s in _parts_with_evidence(segments(lesson.points), said):
        check += (
            f" It gives two correct readings for the part from {fmt(s.from_x)} to {fmt(s.to_x)} {xa.unit}: "
            "that is complete evidence for this part, if it is the part the question asks about."
        )
    return check


def _parts_with_evidence(parts: list[Segment], said: list[float]) -> list[Segment]:
    """Parts of the graph whose two times and right values are all in the answer."""
    found = []
    for s in parts:
        rest = list(said)
        needed = [s.from_x, s.to_x, s.from_y] + ([] if s.kind == "flat" else [s.to_y])
        for n in needed:
            if n not in rest:
                break
            rest.remove(n)  # "0 to 4 minutes, 2 km" does not also give the value 0
        else:
            found.append(s)
    return found


INDIAN_DIGITS = str.maketrans("०१२३४५६७८९೦೧೨೩೪೫೬೭೮೯", "0123456789" * 2)
NUMBER = re.compile(r"\d+(?:\.\d+)?")  # "4,7" is a list, not 4.7


def numbers_in(text: str) -> list[float]:
    found = NUMBER.findall(text.translate(INDIAN_DIGITS))
    return [float(n) for n in found]


def foreign_numbers(text: str, allowed: set[float]) -> list[float]:
    """Numbers in `text` that are not in `allowed` (with a tiny tolerance)."""
    return [n for n in numbers_in(text) if not any(abs(n - a) < 1e-6 for a in allowed)]
