"""Checks on an extracted table. Plain rules, no AI.

Problems are errors that must be fixed before the table can be locked.
Warnings are things the teacher should look at; they do not block.
"""

import math

from .schemas import Flag, GraphTable

MAX_POINTS = 100
MAX_TICKS = 200
MAX_AXIS_MAGNITUDE = 1e12
MIN_TICK = 1e-6

# Units written in different ways on graphs, mapped to the names the
# sound player knows (frontend/src/lib/words.js).
UNIT_ALIASES = {
    "min": "minutes",
    "mins": "minutes",
    "minute": "minutes",
    "minutes": "minutes",
    "s": "seconds",
    "sec": "seconds",
    "secs": "seconds",
    "second": "seconds",
    "seconds": "seconds",
    "h": "hours",
    "hr": "hours",
    "hrs": "hours",
    "hour": "hours",
    "hours": "hours",
    "km": "km",
    "kilometre": "km",
    "kilometres": "km",
    "kilometer": "km",
    "kilometers": "km",
    "m": "m",
    "metre": "m",
    "metres": "m",
    "meter": "m",
    "meters": "m",
}


def normalize_unit(unit: str) -> str:
    cleaned = unit.strip().strip("()[]").strip().rstrip(".")
    return UNIT_ALIASES.get(cleaned.lower(), cleaned)


def normalize_table(table: GraphTable) -> GraphTable:
    """Tidy units and sort readings left to right."""
    fixed = table.model_copy(deep=True)
    fixed.x_axis.unit = normalize_unit(fixed.x_axis.unit)
    fixed.y_axis.unit = normalize_unit(fixed.y_axis.unit)
    fixed.points.sort(key=lambda p: p.x)
    return fixed


def _on_grid(value: float, start: float, step: float) -> bool:
    if step <= 0:
        return True
    ratio = (value - start) / step
    return abs(ratio - round(ratio)) <= 0.02


def _off_grid_flag(i: int, axis_name: str, value: float, start: float, step: float) -> Flag:
    ratio = (value - start) / step
    below = math.floor(ratio)
    if abs(ratio - below - 0.5) <= 0.02:
        # Exactly halfway is a real textbook value (1.5 km), not a misreading:
        # suggesting either side would push the teacher towards a wrong value.
        lo, hi = round(start + below * step, 6), round(start + (below + 1) * step, 6)
        return Flag(
            point=i,
            axis=axis_name,
            message=f"{axis_name} = {value:g} is halfway between grid lines {lo:g} and {hi:g}. Please check it.",
        )
    nearest = round(start + math.floor(ratio + 0.5) * step, 6)
    return Flag(
        point=i,
        axis=axis_name,
        suggestion=nearest,
        message=f"{axis_name} = {value:g} is not on a grid line (nearest: {nearest:g}). Please check it.",
    )


def tilt_flag(rotated_by: float) -> Flag | None:
    """Tell the teacher when the photo had to be straightened."""
    if not rotated_by:
        return None
    return Flag(
        point=None,
        message=f"The photo was tilted by {abs(rotated_by):.1f} degrees and was straightened before reading. "
        "Please check the values carefully.",
    )


def validate_table(table: GraphTable) -> tuple[list[str], list[Flag]]:
    problems: list[str] = []
    warnings: list[Flag] = []
    xa, ya, points = table.x_axis, table.y_axis, table.points

    # Students choose a graph by its title, so an untitled graph cannot be found.
    if not table.title.strip():
        problems.append("The graph has no title.")

    grid_ok = set()
    for name, axis in (("x", xa), ("y", ya)):
        if not axis.unit.strip():
            problems.append(f"The {name} axis has no unit.")
        if not axis.label.strip():
            problems.append(f"The {name} axis has no label.")
        if axis.tick_step <= 0:
            problems.append(f"The {name} axis tick step must be positive.")
        if axis.min >= axis.max:
            problems.append(f"The {name} axis minimum must be smaller than its maximum.")

        if axis.min < axis.max and axis.tick_step > 0:
            span = axis.max - axis.min
            if (not math.isfinite(span) or span / axis.tick_step > MAX_TICKS
                    or max(abs(axis.min), abs(axis.max), axis.tick_step) > MAX_AXIS_MAGNITUDE
                    or axis.tick_step < MIN_TICK
                    or axis.min + axis.tick_step <= axis.min
                    or axis.max - axis.tick_step >= axis.max):
                problems.append(f"The {name} axis scale is too large or its tick step is too small.")
            else:
                grid_ok.add(name)

    if len(points) > MAX_POINTS:
        problems.append(f"A graph can have at most {MAX_POINTS} readings.")
    if len(points) < 2:
        problems.append("The table needs at least two readings.")

    for i, p in enumerate(points, start=1):
        if i > 1 and p.x <= points[i - 2].x:
            problems.append(f"Reading {i}: x must be larger than the reading before it.")
        if not xa.min <= p.x <= xa.max:
            problems.append(f"Reading {i}: x = {p.x:g} is outside the x axis ({xa.min:g} to {xa.max:g}).")
        if not ya.min <= p.y <= ya.max:
            problems.append(f"Reading {i}: y = {p.y:g} is outside the y axis ({ya.min:g} to {ya.max:g}).")
        if "x" in grid_ok and xa.min <= p.x <= xa.max and not _on_grid(p.x, xa.min, xa.tick_step):
            warnings.append(_off_grid_flag(i, "x", p.x, xa.min, xa.tick_step))
        if "y" in grid_ok and ya.min <= p.y <= ya.max and not _on_grid(p.y, ya.min, ya.tick_step):
            warnings.append(_off_grid_flag(i, "y", p.y, ya.min, ya.tick_step))

    if table.confidence_notes.strip():
        warnings.append(Flag(point=None, message=f"The model was unsure: {table.confidence_notes.strip()}"))

    return problems, warnings
