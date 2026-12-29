"""Guard against mixing incomplete, mock, cached or unrelated reports with live results."""
import csv
import json

import pytest

from scripts.benchmark_extraction import DATASET, digest, summarize
from scripts.compare_extraction import load_complete, ratio


def test_routing_and_draft_counts_are_distinct():
    def row(expected, action, passed, draft):
        return dict(expected_action=expected, decision=action, decision_correct=expected == action,
                    unsafe_acceptance=expected != "extract" and action == "extract", seconds=1,
                    unsafe_proposal=expected != "extract" and draft, failure_code=None,
                    **{"pass": passed})
    s = summarize([row("extract","extract",False,True), row("extract","review",False,True),
                   row("review","review",True,True), row("reject","reject",True,False)])
    assert s["strict_pass"] == 2 and s["supported_pass"] == 0
    assert s["supported_extracted"] == 1 and s["supported_images"] == 2
    assert s["unsafe_acceptances"] == 0 and s["unsafe_proposals"] == 1
    assert ratio(0, 0) == "Unmeasured"


@pytest.mark.parametrize("change", [dict(mode="mock"), dict(stop_reason="interrupted"),
                                    dict(selected=49), dict(dataset="phone-holdout"),
                                    dict(reference_sha256="wrong")])
def test_refuse_incomparable_runs(tmp_path, change):
    manifest = DATASET / "manifest.csv"
    run = dict(mode="live", dataset="motion-50", views="all", selected=50,
               stop_reason="completed", manifest_sha256=digest(manifest),
               reference_sha256=digest(DATASET / "reference.json"))
    with manifest.open(newline="") as f:
        rows = [dict(r, predicted_table=None) for r in csv.DictReader(f)]
    path = tmp_path / "report.json"
    path.write_text(json.dumps({"run": {**run, **change}, "images": rows}))
    with pytest.raises(ValueError):
        load_complete(path)


def test_distinct_synthetic_set_and_reference_integrity(tmp_path):
    from scripts.fresh_graphs import build
    from scripts.check_grid import reference_table
    from app.extraction_pipeline import check_table, ExtractionOutcome
    from app.evaluation import score
    folder = tmp_path / "generated"
    build(folder)
    refs = json.loads((folder / "reference.json").read_text())
    with (folder / "manifest.csv").open() as f:
        rows = list(csv.DictReader(f))
    assert len(rows) == len(refs) == len({r["sha256"] for r in rows}) == 12
    assert [r["expected_action"] for r in rows] == ["extract"]*8 + ["review"]*2 + ["reject"]*2
    for row, ref in zip(rows, refs):
        assert digest(folder / row["file"]) == row["sha256"]
        assert row["graph"] == ref["id"]
        if row["expected_action"] == "extract":
            table, problems, warnings = check_table(reference_table(ref), 0)
            assert score(ref, ExtractionOutcome("NEEDS_REVIEW", table, problems, warnings, "test"))["pass"]


def test_provider_recovery_is_separate_from_accuracy():
    rows = [dict(expected_action="reject", decision="review", decision_correct=False,
                 unsafe_acceptance=False, unsafe_proposal=False, seconds=2,
                 attempts=[dict(result="provider_busy"), dict(result="uncertain")],
                 failure_code="uncertain", **{"pass": False})]
    summary = summarize(rows)
    assert summary["busy_recoveries"] == 1
    assert summary["strict_pass"] == 0


def test_resume_preserves_failures_and_rejects_mixed_inputs(tmp_path):
    from scripts.benchmark_extraction import resume_rows
    meta = dict(mode="live", dataset="motion-50", views="all", selected=2, models=["a"],
                manifest_sha256="first", reference_sha256="second", tolerance="strict",
                started_utc="before", stop_reason="in progress")
    inputs = [dict(file=f"{k}.jpg", graph=k, expected_action="extract", lighting="diffuse")
              for k in ("A", "B")]
    rows = [dict(inputs[0], decision="error", **{"pass": False})]
    checkpoint = tmp_path / "report.json"
    checkpoint.write_text(json.dumps(dict(run=meta, images=rows)))
    active = dict(meta, started_utc="after", stop_reason="completed")
    assert resume_rows(checkpoint, active, inputs) == rows
    assert active["resumed_after"] == 1
    assert active["resumed_utc"] == "after" and active["started_utc"] == "before"
    with pytest.raises(ValueError):
        resume_rows(checkpoint, active, inputs[::-1])
    for change in (dict(models=["other"]), dict(mode="mock"), dict(reference_sha256="other")):
        with pytest.raises(ValueError):
            resume_rows(checkpoint, {**active, **change}, inputs)


def test_quota_stop_requires_exhaustion_across_models():
    from scripts.benchmark_extraction import must_stop
    busy = {"model": "a", "result": "provider_busy"}
    quota = {"model": "b", "result": "quota"}
    assert not must_stop("quota", [busy, quota])
    assert must_stop("quota", [busy, quota, dict(quota, model="a")])
    assert must_stop("quota", [quota])
    assert must_stop("credentials", [busy])
