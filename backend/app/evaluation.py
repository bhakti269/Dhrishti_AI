"""Reference scores; no model calls, no reference information sent to a reader."""
from .extraction_pipeline import ExtractionOutcome
from .validation import normalize_unit


def close(a, b, tolerance=1e-8):
    return abs(a - b) <= tolerance


def match_count(expected, actual, tx, ty):
    """Ordered one-to-one matching; repeated/extra markers cannot inflate recall."""
    previous = [0] * (len(actual) + 1)
    for x, y in expected:
        current = [0]
        for j, (a, b) in enumerate(actual, start=1):
            match = previous[j - 1] + 1 if close(x, a, tx) and close(y, b, ty) else 0
            current.append(max(match, previous[j], current[-1]))
        previous = current
    return previous[-1]


def stops(points):
    """Maximal horizontal sections, not separate stops for each marker."""
    intervals = []
    for (x, y), (a, b) in zip(points, points[1:]):
        if close(y, b):
            if intervals and close(intervals[-1][1], x):
                intervals[-1][1] = a
            else:
                intervals.append([x, a])
    return intervals


def geometry_matches(expected, actual, tx, ty):
    """Compare interpolation at all interior breakpoints on the common domain."""
    if len(actual) < 2 or not close(expected[0][0], actual[0][0], tx) or not close(expected[-1][0], actual[-1][0], tx):
        return False

    def at(points, x):
        if x <= points[0][0]:
            return points[0][1]
        for (a, y), (b, z) in zip(points, points[1:]):
            if x <= b:
                return y + (z - y) * (x - a) / (b - a)
        return points[-1][1]

    return all(close(at(expected, x), at(actual, x), ty) for x in {p[0] for p in expected + actual})


def score(reference: dict, outcome: ExtractionOutcome) -> dict:
    expected_action = reference["expected_action"]
    decision = outcome.decision
    result = {
        "expected_action": expected_action, "decision": decision,
        "decision_correct": decision == expected_action,
        "unsafe_acceptance": expected_action != "extract" and decision == "extract",
        "unsafe_proposal": expected_action != "extract" and outcome.table is not None,
        "valid_table": outcome.table is not None and not outcome.problems,
        "failure_code": outcome.failure_code,
        "model": outcome.extractor,
        "pass": decision == expected_action,
    }
    if expected_action != "extract":
        return result
    expected = list(next(iter(reference["series"].values())))
    axes = reference["axes"]
    tx, ty = axes["x_minor_tick"] * 0.1, axes["y_minor_tick"] * 0.1
    table = outcome.table
    actual = [[p.x, p.y] for p in table.points] if table else []
    checks = {}
    for axis in ("x", "y"):
        a = getattr(table, axis + "_axis") if table else None
        unit = normalize_unit(reference[axis + "_unit"])
        checks.update({
            axis + "_unit": bool(a and a.unit == unit),
            axis + "_min": bool(a and close(a.min, axes.get(axis + "_min", 0))),
            axis + "_max": bool(a and close(a.max, axes[axis + "_max"])),
            axis + "_tick": bool(a and close(a.tick_step, axes[axis + "_major_tick"])),
        })
    usable = result["valid_table"] and checks["x_unit"] and checks["y_unit"]
    matched = match_count(expected, actual, tx, ty) if usable else 0
    exact = match_count(expected, actual, 1e-8, 1e-8) if usable else 0
    expected_stops = reference["stops"]
    found = stops(actual) if usable else []
    stop_match = bool(usable and len(found) == len(expected_stops) and
                      all(close(a, x, tx) and close(b, y, tx) for (a, b), (x, y) in zip(found, expected_stops)))
    geometry = bool(usable and geometry_matches(expected, actual, tx, ty))
    result.update({
        "expected_points": len(expected), "actual_points": len(actual),
        "matched_points": matched, "exact_points": exact,
        "point_precision": matched / len(actual) if actual else 0,
        "point_recall": matched / len(expected),
        "axis_checks": checks, "axis_correct": sum(checks.values()),
        "axis_total": len(checks), "axis_pass": all(checks.values()),
        "stops_match": stop_match, "geometry_match": geometry,
        "pass": bool(decision == "extract" and usable and all(checks.values()) and matched == len(expected) == len(actual) and stop_match and geometry),
    })
    return result
