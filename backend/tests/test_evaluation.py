import json
from pathlib import Path

import pytest
from pydantic import ValidationError

from app.evaluation import match_count, score, stops
from app.extraction_pipeline import ExtractionOutcome, check_table
from app.schemas import Axis, GraphTable, Point

REFS = {g["id"]: g for g in json.loads((Path(__file__).parents[1] / "test-data/motion-50/reference.json").read_text())}


def perfect(ref):
    a = ref["axes"]
    return GraphTable(title="Reference", confidence_notes="",
                      x_axis=Axis(label="Time", unit=ref["x_unit"], min=0, max=a["x_max"], tick_step=a["x_major_tick"]),
                      y_axis=Axis(label="Distance", unit=ref["y_unit"], min=0, max=a["y_max"], tick_step=a["y_major_tick"]),
                      points=[Point(x=x, y=y) for x, y in next(iter(ref["series"].values()))])


def outcome(table):
    table, problems, warnings = check_table(table, 0)
    return ExtractionOutcome("NEEDS_REVIEW", table, problems, warnings, "fixture")


@pytest.mark.parametrize("key", ["G04", "G05", "G06", "G08", "G09", "G10"])
def test_perfect_reference_passes_every_metric(key):
    ref = REFS[key]
    result = score(ref, outcome(perfect(ref)))
    assert result["pass"] and result["axis_pass"] and result["stops_match"] and result["geometry_match"]
    assert result["point_recall"] == result["point_precision"] == 1


def test_missing_marker_does_not_pass_even_if_geometry_matches():
    ref = {**REFS["G10"], "series": {"test": [[0, 3], [5, 3], [10, 3]]}}
    table = perfect(ref)
    table.points.pop(1)
    result = score(ref, outcome(table))
    assert result["geometry_match"]
    assert not result["pass"] and result["point_recall"] < 1


def test_duplicate_marker_cannot_inflate_recall():
    assert match_count([(0, 0), (1, 1)], [(0, 0), (0, 0)], .1, .1) == 1


def test_wrong_units_and_invalid_table_do_not_get_point_credit():
    ref = REFS["G08"]
    table = perfect(ref)
    table.x_axis.unit = "seconds"
    assert score(ref, outcome(table))["matched_points"] == 0


def test_technical_failure_never_counts_as_correct_rejection():
    failed = ExtractionOutcome("EXTRACTION_FAILED", None, [], [], "test", "timeout", "timeout")
    assert not score(REFS["G02"], failed)["pass"]
    assert score(REFS["G08"], failed)["expected_points"] > 0
    assert score(REFS["G08"], failed)["matched_points"] == 0


def test_unsupported_classification_and_unsafe_acceptance():
    rejected = ExtractionOutcome("UNSUPPORTED", None, [], [], "test")
    assert score(REFS["G02"], rejected)["pass"]
    assert score(REFS["G02"], outcome(perfect(REFS["G08"])))["unsafe_acceptance"]


def test_merge_adjacent_flat_segments():
    assert stops([[0,0],[1,0],[2,0],[3,1],[4,1]]) == [[0,2],[3,4]]


@pytest.mark.parametrize("value", [float("nan"), float("inf"), -float("inf")])
def test_non_finite_input_refused(value):
    with pytest.raises(ValidationError):
        Point(x=value, y=1)


def test_tiny_ticks_and_excessive_readings_block_locking():
    table = perfect(REFS["G08"])
    table.x_axis.tick_step = 1e-309
    table.points = [Point(x=i/100, y=0) for i in range(101)]
    result = outcome(table)
    assert any("tick step is too small" in p for p in result.problems)
    assert any("at most 100" in p for p in result.problems)


def test_deferred_correct_table_keeps_marker_credit_but_fails_strict_pass():
    ref = REFS["G04"]
    deferred = outcome(perfect(ref))
    deferred.status = "REVIEW_REQUIRED"
    result = score(ref, deferred)
    assert result["point_recall"] == 1 and not result["pass"]
