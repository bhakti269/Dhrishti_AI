"""Run the production image + extractor pipeline against the fixed Motion-50 references."""
import argparse
import csv
import hashlib
import json
import statistics
import sys
import time
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path

BACKEND = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND))

from app.config import get_settings
from app.evaluation import score
from app.extraction_pipeline import read_graph, ExtractionOutcome
from app.extractors import make_extractor
from app.images import ImageError, prepare_image

DATASET = BACKEND / "test-data" / "motion-50"


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def summarize(rows):
    supported = [r for r in rows if r["expected_action"] == "extract"]
    count = lambda key: sum(bool(r.get(key)) for r in rows)
    total = lambda key: sum(r.get(key, 0) for r in supported)
    return {
        "images": len(rows), "decision_correct": count("decision_correct"),
        "strict_pass": count("pass"), "unsafe_acceptances": count("unsafe_acceptance"),
        "supported_images": len(supported), "axis_fields_correct": total("axis_correct"),
        "axis_fields_total": total("axis_total"), "matched_points": total("matched_points"),
        "exact_points": total("exact_points"), "expected_points": total("expected_points"),
        "actual_points": total("actual_points"), "geometry_matches": count("geometry_match"),
        "stop_matches": count("stops_match"), "failure_codes": dict(Counter(r["failure_code"] for r in rows if r["failure_code"])),
        "median_seconds": round(statistics.median(r["seconds"] for r in rows), 3) if rows else None,
    }


def write_report(out, metadata, rows):
    summary = summarize(rows)
    views = {v: summarize([r for r in rows if r["lighting"] == v]) for v in sorted({r["lighting"] for r in rows})}
    graphs = {g: summarize([r for r in rows if r["graph"] == g]) for g in sorted({r["graph"] for r in rows})}
    payload = {"run": metadata, "summary": summary, "by_view": views, "by_graph": graphs, "images": rows}
    (out / "report.json").write_text(json.dumps(payload, indent=2, allow_nan=False) + "\n")
    if rows:
        fields = list(dict.fromkeys(k for row in rows for k in row))
        with (out / "images.csv").open("w", newline="") as f:
            writer = csv.DictWriter(f, fieldnames=fields)
            writer.writeheader()
            writer.writerows({k: json.dumps(v, ensure_ascii=False) if isinstance(v, (dict, list)) else v
                              for k, v in row.items()} for row in rows)
    s = summary
    def ratio(n, d): return f"{n}/{d} ({n/d:.1%})" if d else "N/A"
    label = "MOCK diagnostic — NOT AI accuracy" if metadata["mode"] == "mock" else "Live Gemini evaluation"
    lines = [
        "# Motion-50 extraction benchmark", "", f"**{label}**", "",
        f"Completed {s['images']} of {metadata['selected']} selected views. Stop reason: {metadata['stop_reason']}.",
        "Five views per source graph are correlated; this is a small controlled dataset, not a field trial.", "",
        "| Metric | Result |", "|---|---|",
        f"| Decision accuracy | {ratio(s['decision_correct'],s['images'])} |",
        f"| Strict end-to-end pass | {ratio(s['strict_pass'],s['images'])} |",
        f"| Unsafe acceptance (review/reject reference returned as extract) | {s['unsafe_acceptances']} |",
        f"| Axis fields correct | {ratio(s['axis_fields_correct'],s['axis_fields_total'])} |",
        f"| Marker recall (10% minor tick tolerance) | {ratio(s['matched_points'],s['expected_points'])} |",
        f"| Marker precision (same tolerance) | {ratio(s['matched_points'],s['actual_points'])} |",
        f"| Exact marker recall | {ratio(s['exact_points'],s['expected_points'])} |",
        f"| Geometry matches | {ratio(s['geometry_matches'],s['supported_images'])} |",
        f"| Stop matches | {ratio(s['stop_matches'],s['supported_images'])} |",
        f"| Median end-to-end latency (s) | {s['median_seconds']} |",
        "", "## By simulated photo condition", "", "| Lighting | Decisions | Strict passes | Unsafe accepts |",
        "|---|---|---|---|",
    ]
    for v, r in views.items():
        lines.append(f"| {v} | {r['decision_correct']}/{r['images']} | {r['strict_pass']}/{r['images']} | {r['unsafe_acceptances']} |")
    lines += ["", "## By source graph", "", "| Graph | Decisions | Strict passes |", "|---|---|---|"]
    for g, r in graphs.items():
        lines.append(f"| {g} | {r['decision_correct']}/{r['images']} | {r['strict_pass']}/{r['images']} |")
    lines += ["", "See report.json and images.csv for per-view scores, errors, model, and timing.", ""]
    (out / "report.md").write_text("\n".join(lines))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--mode", choices=["mock", "live"], default="mock")
    parser.add_argument("--views", choices=["diffuse", "all"], default="diffuse")
    parser.add_argument("--limit", type=int, help="maximum number of selected images")
    parser.add_argument("--delay", type=float, default=5, help="seconds between live requests")
    parser.add_argument("--out", type=Path, default=None)
    args = parser.parse_args()
    if (args.limit is not None and args.limit < 1) or args.delay < 0:
        parser.error("limit must be positive and delay nonnegative")
    settings = get_settings()
    if args.mode == "live" and not settings.gemini_api_key:
        parser.error("Live mode requires GEMINI_API_KEY. No mock substitution.")
    kind = "gemini" if args.mode == "live" else "mock"
    reader = make_extractor(kind, settings.gemini_api_key, settings.gemini_model, settings.gemini_fallback_model)
    manifest, reference = DATASET / "manifest.csv", DATASET / "reference.json"
    refs = {r["id"]: r for r in json.loads(reference.read_text())}
    with manifest.open(newline="") as f:
        selected = [r for r in csv.DictReader(f) if args.views == "all" or r["lighting"] == "diffuse"]
    selected = selected[:args.limit]
    # Audit data before any request; hashes prevent silent test fixture drift.
    for r in selected:
        path = DATASET / r["file"]
        if not path.resolve().is_relative_to(DATASET.resolve()) or digest(path) != r["sha256"]:
            parser.error(f"Dataset integrity check failed: {r['file']}")
        if refs[r["graph"]]["expected_action"] != r["expected_action"]:
            parser.error(f"Manifest/reference disagreement: {r['file']}")
    stamp = datetime.now(timezone.utc)
    out = args.out or BACKEND / ".runtime" / "benchmarks" / f"{args.mode}-{stamp:%Y%m%dT%H%M%S%fZ}"
    out.mkdir(parents=True, exist_ok=False)
    metadata = {
        "mode": args.mode, "dataset": "motion-50", "views": args.views,
        "started_utc": stamp.isoformat(), "selected": len(selected),
        "manifest_sha256": digest(manifest), "reference_sha256": digest(reference),
        "models": reader.models if kind == "gemini" else ["mock"],
        "tolerance": "10% of reference minor tick per axis; exact absolute tolerance 1e-8",
        "stop_reason": "completed",
    }
    rows = []
    try:
        for i, r in enumerate(selected):
            start = time.perf_counter()
            quality = None
            try:
                prepared = prepare_image((DATASET / r["file"]).read_bytes())
                quality = prepared.quality
                # Unattended runs cannot provide a teacher confirmation.
                if quality.decision != "ready":
                    result = ExtractionOutcome("REVIEW_REQUIRED", None, [], [], kind,
                                               ", ".join(quality.issues), "capture_" + quality.decision)
                else:
                    result = read_graph(reader, prepared.png, prepared.rotated_by, metadata["models"][0])
                tilt = prepared.rotated_by
            except ImageError as exc:
                result = ExtractionOutcome("EXTRACTION_FAILED", None, [], [], kind, str(exc), "image_error")
                tilt = None
            row = {"file": r["file"], "graph": r["graph"], "lighting": r["lighting"],
                   "reference_rotation": float(r["rotation_degrees"]), "corrected_tilt": tilt,
                   "capture": quality.decision if quality else None, "capture_issues": quality.issues if quality else [],
                   "seconds": round(time.perf_counter() - start, 3),
                   **score(refs[r["graph"]], result), "problems": result.problems, "error": result.error,
                   "predicted_table": result.table.model_dump() if result.table else None,
                   "warnings": [flag.model_dump() for flag in result.warnings],
                   "reference_series": refs[r["graph"]]["series"] if r["expected_action"] == "extract" else None,
                   "reference_axes": refs[r["graph"]].get("axes")}
            rows.append(row)
            print(f"{i+1}/{len(selected)} {r['file']}: {row['decision']} | {'PASS' if row['pass'] else 'FAIL'}", flush=True)
            if args.mode == "live" and result.failure_code in {"quota", "network", "credentials", "provider_error"}:
                metadata["stop_reason"] = result.failure_code
                break
            if args.mode == "live" and i + 1 < len(selected):
                time.sleep(args.delay)
    except KeyboardInterrupt:
        metadata["stop_reason"] = "interrupted"
    except Exception:
        metadata["stop_reason"] = "unexpected exception"
        raise
    finally:
        write_report(out, metadata, rows)
        print(f"Report: {out}", flush=True)
    return 0 if metadata["stop_reason"] == "completed" else 1


if __name__ == "__main__":
    raise SystemExit(main())
