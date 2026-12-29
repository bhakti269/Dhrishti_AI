"""Validate the fixed design without rendering images or calling the provider."""

import csv
import hashlib
import json
import sys
from collections import Counter
from pathlib import Path

import pytest

from app.evaluation import score
from app.extraction_pipeline import check_table, ExtractionOutcome
from scripts import motion200 as suite
from scripts.benchmark_extraction import verify_motion200, resume_rows, digest
from scripts.check_grid import reference_table


def test_signature_ignores_scale_offset_and_collinear_subdivision():
    assert suite.signature([(0, 0), (1, 2), (2, 2)]) == suite.signature(
        [(1, 5), (3, 7), (5, 9), (9, 9)]
    )


# The frozen reference, rounded to six decimals. The Mac check below ties it to the freeze.
ROUNDED = "5406149f42458b3a7c471961143bcc869654a2d5eecc4b8997781aa9633927ae"


def rounded(value):
    """The curves use powers, whose last digit differs between Mac, Windows and Linux."""
    if isinstance(value, dict):
        return {k: rounded(v) for k, v in value.items()}
    if isinstance(value, (list, tuple)):
        return [rounded(v) for v in value]
    return round(value, 6) if isinstance(value, float) else value


def fingerprint(cases):
    return hashlib.sha256((json.dumps(cases, indent=2) + "\n").encode()).hexdigest()


def test_frozen_design_and_reference_scores():
    cases, plan, _ = suite.design()
    seen = suite.prior_shapes()
    assert len(seen) == 137
    assert len(cases) == 200
    assert Counter(ref["expected_action"] for ref in cases) == dict(
        extract=160, review=20, reject=20
    )
    assert Counter((layout, slot % 5) for layout, slot in plan) == {
        (layout, view): 4 for layout in suite.STYLES for view in range(5)
    }
    for i, ref in enumerate(cases, 1):
        ref["id"] = f"H{i:03}"
        shape = suite.signature(ref["series"]["A"])
        assert shape not in seen
        seen.add(shape)
        if ref["kind"] == "corners_only":
            assert len(shape) == len(ref["series"]["A"])
        if ref["expected_action"] == "extract":
            table, problems, warnings = check_table(reference_table(ref), 0)
            outcome = ExtractionOutcome(
                "NEEDS_REVIEW", table, problems, warnings, "reference"
            )
            assert score(ref, outcome)["pass"]
    freeze = json.loads(
        Path(suite.__file__).with_name("motion200-freeze.json").read_text()
    )
    assert fingerprint(rounded(cases)) == ROUNDED
    if sys.platform == "darwin":  # the dataset was frozen on a Mac
        assert fingerprint(cases) == freeze["reference.json"]


def test_refuse_changed_fixture_and_checkpoint(tmp_path):
    (tmp_path / "manifest.csv").write_text("changed")
    with pytest.raises(ValueError, match="manifest.csv"):
        verify_motion200(tmp_path)
    path = tmp_path / "report.json"
    path.write_text(json.dumps({"run": {"app_sha256": "old"}, "images": []}))
    with pytest.raises(ValueError, match="application code"):
        resume_rows(path, {"app_sha256": "new"}, [])


@pytest.mark.skipif(not suite.DEST.exists(), reason="Optional Motion-200 images absent")
def test_local_image_hashes():
    verify_motion200(suite.DEST)
    with (suite.DEST / "manifest.csv").open(newline="") as f:
        rows = list(csv.DictReader(f))
    assert len(rows) == len({row["sha256"] for row in rows}) == 200
    for row in rows:
        assert digest(suite.DEST / row["file"]) == row["sha256"]
