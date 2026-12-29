"""Run production extraction against a named synthetic dataset or verified phone collection."""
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

from scripts.phone_holdout import digest, load_holdout
from app.config import get_settings
from app.evaluation import score
from app.extraction_pipeline import read_graph, ExtractionOutcome
from app.extractors import make_extractor
from app.images import ImageError, prepare_image

DATASET = BACKEND / "test-data" / "motion-50"
MOTION200 = BACKEND / "test-data" / "motion-200"
MOTION100 = BACKEND / "test-data" / "motion-100"
if not MOTION100.is_dir():
    MOTION100 = BACKEND.parent / "Drishti-Motion-100"
FRESH = BACKEND / ".runtime" / "fresh-12"
NAMES = {"motion-200": "Motion-200", "motion-50": "Motion-50", "drishti-motion-100-synthetic": "Drishti Motion-100",
         "fresh-12": "Fresh-12", "phone-holdout": "Phone holdout"}


def verify_motion200(dataset):
    freeze = json.loads((BACKEND / "scripts/motion200-freeze.json").read_text())
    for name in ("manifest.csv", "reference.json"):
        if digest(dataset / name) != freeze[name]:
            raise ValueError(f"Motion-200 changed since freeze: {name}")


def app_hash():
    source = hashlib.sha256()
    for path in sorted((BACKEND / "app").rglob("*.py")):
        source.update(path.relative_to(BACKEND).as_posix().encode())
        source.update(bytes.fromhex(digest(path)))
    return source.hexdigest()


def summarize(rows):
    supported = [r for r in rows if r["expected_action"] == "extract"]
    extracted = [r for r in supported if r["decision"] == "extract"]
    count = lambda key: sum(bool(r.get(key)) for r in rows)
    total = lambda key: sum(r.get(key, 0) for r in supported)
    return {
        "refined_tables": count("original_table"),
        "attempt_outcomes": dict(Counter(a["result"] for r in rows for a in r.get("attempts", []))),
        "busy_recoveries": sum(r["decision"] != "error" and any(
            a["result"] == "provider_busy" for a in r.get("attempts", [])) for r in rows),
        "images": len(rows), "decision_correct": count("decision_correct"),
        "strict_pass": count("pass"), "unsafe_acceptances": count("unsafe_acceptance"),
        "perspective_corrected": count("perspective_corrected"),
        "supported_extracted": len(extracted),
        "supported_pass": sum(bool(r["pass"]) for r in extracted),
        "decisions": dict(Counter(r["decision"] for r in rows)),
        "capture": dict(Counter(r.get("capture") or "unknown" for r in rows)),
        "verification": dict(Counter((r.get("image_check") or {}).get("state", "no table") for r in rows)),
        "unsafe_proposals": count("unsafe_proposal"),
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
    if metadata["dataset"] == "motion-200":
        payload["by_layout"] = {key: summarize([r for r in rows if r["layout"] == key])
                                for key in sorted({r["layout"] for r in rows})}
    temp = out / "report.json.tmp"
    temp.write_text(json.dumps(payload, indent=2, allow_nan=False) + "\n")
    temp.replace(out / "report.json")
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
    phone = metadata["dataset"] == "phone-holdout"
    name = NAMES[metadata["dataset"]]
    negative = s["images"] - s["supported_images"]
    lines = [
        f"# {name} extraction benchmark", "", f"**{label}**", "",
        f"Completed {s['images']} of {metadata['selected']} selected views. Stop reason: {metadata['stop_reason']}.",
        f"{len(graphs)} distinct graph IDs. Repeated layouts or views can be correlated.",
        "Camera provenance and manual checks are attested by the contributor." if phone else
        f"{name} consists of simulated views. This is a development benchmark.",
        "No teacher publication outcomes are measured by this run.", "",
        "| Metric | Result |", "|---|---|",
        f"| Refined by measured grid | {s['refined_tables']} |",
        f"| Non-error results after a busy response | {s['busy_recoveries']} |",
        f"| Perspective corrected | {ratio(s['perspective_corrected'],s['images'])} |",
        f"| Decision accuracy | {ratio(s['decision_correct'],s['images'])} |",
        f"| Strict end-to-end pass | {ratio(s['strict_pass'],s['images'])} |",
        f"| Supported inputs routed to extract | {ratio(s['supported_extracted'],s['supported_images'])} |",
        f"| Strictly correct among supported extractions | {ratio(s['supported_pass'],s['supported_extracted'])} |",
        f"| Strictly correct among all supported views | {ratio(s['supported_pass'],s['supported_images'])} |",
        f"| Unsafe acceptance (review/reject reference returned as extract) | {ratio(s['unsafe_acceptances'],negative)} |",
        f"| Review/reject references with any proposed table, including deferred drafts | {ratio(s['unsafe_proposals'],negative)} |",
        f"| Axis fields correct | {ratio(s['axis_fields_correct'],s['axis_fields_total'])} |",
        f"| Marker recall (10% minor tick tolerance) | {ratio(s['matched_points'],s['expected_points'])} |",
        f"| Marker precision (same tolerance) | {ratio(s['matched_points'],s['actual_points'])} |",
        f"| Exact marker recall | {ratio(s['exact_points'],s['expected_points'])} |",
        f"| Geometry matches | {ratio(s['geometry_matches'],s['supported_images'])} |",
        f"| Stop matches | {ratio(s['stop_matches'],s['supported_images'])} |",
        f"| Median end-to-end latency (s) | {s['median_seconds']} |",
        "", "## By photo condition", "", "| Lighting | Decisions | Strict passes | Unsafe accepts |",
        "|---|---|---|---|",
    ]
    for v, r in views.items():
        lines.append(f"| {v} | {r['decision_correct']}/{r['images']} | {r['strict_pass']}/{r['images']} | {r['unsafe_acceptances']} |")
    if "by_layout" in payload:
        lines += ["", "## By layout", "", "| Layout | Strict passes | Unsafe accepts |", "|---|---|---|"]
        for key, group in payload["by_layout"].items():
            lines.append(f"| {key} | {group['strict_pass']}/{group['images']} | {group['unsafe_acceptances']} |")
    lines += ["", "## By source graph", "", "| Graph | Decisions | Strict passes |", "|---|---|---|"]
    for g, r in graphs.items():
        lines.append(f"| {g} | {r['decision_correct']}/{r['images']} | {r['strict_pass']}/{r['images']} |")
    lines += ["", "## Routing and review", ""]
    for key in ("capture", "verification", "decisions", "failure_codes", "attempt_outcomes"):
        counts = ", ".join(f"{k} ({v})" for k, v in summary[key].items()) or "None"
        lines.append(f"- {key.replace('_', ' ').capitalize()} — {counts}")
    lines += ["", "See report.json and images.csv for per-view scores, errors, model, and timing.", ""]
    (out / "report.md").write_text("\n".join(lines))


def resume_rows(path, metadata, selected):
    """Reuse a complete prefix only, including failed outcomes. Keep the source intact."""
    report = json.loads(path.read_text())
    run, rows = report["run"], report["images"]
    if metadata.get("app_sha256") != run.get("app_sha256"):
        raise ValueError("Checkpoint differs in application code")
    for field in ("mode", "dataset", "views", "selected", "models", "tolerance",
                  "manifest_sha256", "reference_sha256"):
        if run[field] != metadata[field]:
            raise ValueError(f"Checkpoint differs in {field}")
    if run["stop_reason"] == "completed" or not 0 < len(rows) < len(selected):
        raise ValueError("Expected a partial benchmark with saved images")
    for row, item in zip(rows, selected):
        if any(row[k] != item[k] for k in ("file", "graph", "expected_action", "lighting")):
            raise ValueError("Checkpoint does not match the ordered input files")
    metadata["checkpoints"] = [*run.get("checkpoints", []), {
        "after": len(rows), "reason": run["stop_reason"], "sha256": digest(path),
        "resumed_utc": metadata["started_utc"],
    }]
    metadata["resumed_from_sha256"] = digest(path)
    metadata["resumed_after"] = len(rows)
    metadata["resumed_utc"] = metadata["started_utc"]
    metadata["started_utc"] = run["started_utc"]
    return rows


def must_stop(code, attempts):
    if code != "quota":
        return code in {"network", "credentials", "provider_error"}
    # One rate-limited model does not imply exhausted quota across all models.
    # The reader will skip that model on the next image during its cooldown.
    return not any(a["result"] in {"provider_busy", "timeout"} and
                   not any(b["model"] == a["model"] and b["result"] == "quota" for b in attempts)
                   for a in attempts)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--mode", choices=["mock", "live"], default="mock")
    parser.add_argument("--views", choices=["diffuse", "all"], default="diffuse")
    parser.add_argument("--limit", type=int, help="maximum number of selected images")
    parser.add_argument("--delay", type=float, default=5, help="seconds between live requests")
    group = parser.add_mutually_exclusive_group()
    group.add_argument("--motion-200", action="store_true", help="Frozen synthetic holdout, all 200 cases")
    group.add_argument("--motion-100", action="store_true", help="Use test-data/motion-100 or ../Drishti-Motion-100")
    group.add_argument("--fresh-12", action="store_true", help="Use scripts/fresh_graphs.py output")
    group.add_argument("--phone-holdout", type=Path, help="Private annotated phone collection, separate from Motion-50")
    parser.add_argument("--resume", type=Path, help="Continue an interrupted report.json into a new directory")
    parser.add_argument("--out", type=Path, default=None)
    args = parser.parse_args()
    if (args.limit is not None and args.limit < 1) or args.delay < 0:
        parser.error("limit must be positive and delay nonnegative")
    settings = get_settings()
    if args.mode == "live" and not settings.gemini_api_key:
        parser.error("Live mode requires GEMINI_API_KEY. No mock substitution.")
    kind = "gemini" if args.mode == "live" else "mock"
    reader = make_extractor(kind, settings.gemini_api_key, settings.gemini_model, settings.gemini_fallback_model,
                            settings.gemini_recovery_model)
    dataset = args.phone_holdout or DATASET
    dataset_id = "phone-holdout" if args.phone_holdout else "motion-50"
    if args.motion_200:
        dataset, dataset_id = MOTION200, "motion-200"
        args.views = "all"
        if args.limit is not None:
            parser.error("Motion-200 requires the complete set.")
        try:
            verify_motion200(dataset)
        except (OSError, ValueError) as exc:
            parser.error(str(exc))
    elif args.motion_100 or args.fresh_12:
        dataset, dataset_id = ((MOTION100, "drishti-motion-100-synthetic") if args.motion_100
                               else (FRESH, "fresh-12"))
        if not (dataset / "manifest.csv").is_file():
            parser.error(f"Missing dataset at {dataset}. Unpack Motion-100 or run scripts/fresh_graphs.py.")
        args.views = "all"
    if args.phone_holdout:
        if args.views != "all" or args.limit is not None:
            parser.error("Use --views all without --limit for a complete phone holdout.")
        try:
            selected, refs = load_holdout(dataset)
        except (ValueError, OSError) as exc:
            parser.error(str(exc))
        manifest = reference = dataset / "annotations.json"
    else:
        manifest, reference = dataset / "manifest.csv", dataset / "reference.json"
        refs = {r["id"]: r for r in json.loads(reference.read_text())}
        with manifest.open(newline="") as f:
            selected = [r for r in csv.DictReader(f) if args.views == "all" or r["lighting"] == "diffuse"]
    if args.motion_200 or args.motion_100 or args.fresh_12:
        expected = 200 if args.motion_200 else 100 if args.motion_100 else 12
        if (len(selected) != expected or len(refs) != expected or
                {r["graph"] for r in selected} != set(refs) or
                len({r["sha256"] for r in selected}) != expected):
            parser.error("Expected a complete collection of distinct graphs.")
    selected = selected[:args.limit]
    # Audit data before any request; hashes prevent silent test fixture drift.
    for r in selected:
        path = dataset / r["file"]
        if not path.resolve().is_relative_to(dataset.resolve()) or digest(path) != r["sha256"]:
            parser.error(f"Dataset integrity check failed: {r['file']}")
        if refs[r["graph"]]["expected_action"] != r["expected_action"]:
            parser.error(f"Manifest/reference disagreement: {r['file']}")
    stamp = datetime.now(timezone.utc)
    prefix = "phone-" if args.phone_holdout else ""
    out = args.out or BACKEND / ".runtime" / "benchmarks" / f"{prefix}{args.mode}-{stamp:%Y%m%dT%H%M%S%fZ}"
    metadata = {
        "mode": args.mode, "dataset": dataset_id, "views": args.views,
        "started_utc": stamp.isoformat(), "selected": len(selected),
        "manifest_sha256": digest(manifest), "reference_sha256": digest(reference),
        "models": reader.models if kind == "gemini" else ["mock"],
        "tolerance": "10% of reference minor tick per axis; exact absolute tolerance 1e-8",
        "stop_reason": "completed",
    }
    if args.motion_200:
        metadata["app_sha256"] = app_hash()
    try:
        rows = resume_rows(args.resume, metadata, selected) if args.resume else []
    except (OSError, ValueError, KeyError, TypeError) as exc:
        parser.error(f"Invalid checkpoint: {exc}")
    out.mkdir(parents=True, exist_ok=False)
    try:
        for i, r in enumerate(selected[len(rows):], start=len(rows)):
            start = time.perf_counter()
            quality = None
            rectified = False
            try:
                data = (dataset / r["file"]).read_bytes()
                if hashlib.sha256(data).hexdigest() != r["sha256"]:
                    raise ValueError("Photo changed after validation")
                prepared = prepare_image(data)
                quality = prepared.quality
                rectified = prepared.before_rectification is not None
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
                   "reference_rotation": float(r["rotation_degrees"]) if "rotation_degrees" in r else None, "corrected_tilt": tilt,
                   "original_table": result.original_table.model_dump() if result.original_table else None,
                   "attempts": getattr(reader, "attempts", []) if quality and quality.decision == "ready" else [],
                   "perspective_corrected": rectified,
                   "capture": quality.decision if quality else None, "capture_issues": quality.issues if quality else [],
                   "seconds": round(time.perf_counter() - start, 3),
                   **score(refs[r["graph"]], result), "problems": result.problems, "error": result.error,
                   "image_check": result.image_check.model_dump() if result.image_check else None,
                   "predicted_table": result.table.model_dump() if result.table else None,
                   "warnings": [flag.model_dump() for flag in result.warnings],
                   "reference_series": refs[r["graph"]]["series"] if r["expected_action"] == "extract" else None,
                   "reference_axes": refs[r["graph"]].get("axes")}
            if args.motion_200:
                row.update(layout=r["layout"], kind=r["kind"])
            rows.append(row)
            print(f"{i+1}/{len(selected)} {r['file']}: {row['decision']} | {'PASS' if row['pass'] else 'FAIL'}", flush=True)
            if args.mode == "live" and must_stop(result.failure_code, row["attempts"]):
                metadata["stop_reason"] = result.failure_code
                break
            if args.mode == "live" and i + 1 < len(selected):
                # A terminated process must never leave a partial report marked complete.
                write_report(out, {**metadata, "stop_reason": "in progress"}, rows)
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
