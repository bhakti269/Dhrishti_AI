"""Compare complete live motion runs with the same references, independently of the provider."""
import argparse
import csv
import json
import sys
from collections import Counter
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from scripts.benchmark_extraction import MOTION200, DATASET, MOTION100, FRESH, NAMES, digest, summarize


def load_complete(path):
    report = json.loads(path.read_text())
    run, rows = report["run"], report["images"]
    dataset = {"motion-200": MOTION200, "motion-50": DATASET, "drishti-motion-100-synthetic": MOTION100,
               "fresh-12": FRESH}.get(run["dataset"])
    if dataset is None:
        raise ValueError("Only named synthetic benchmarks can be compared.")
    manifest = dataset / "manifest.csv"
    with manifest.open(newline="") as f:
        inputs = {r["file"]: r for r in csv.DictReader(f)}
    if (run["mode"] != "live" or run["views"] != "all"
            or run["stop_reason"] != "completed" or len(rows) != run["selected"] or len(rows) != len(inputs)
            or {r["file"] for r in rows} != set(inputs)
            or digest(manifest) != run["manifest_sha256"]
            or digest(dataset / "reference.json") != run["reference_sha256"]):
        raise ValueError(f"Expected a complete live run on the current dataset: {path}")
    for row in rows:
        ref = inputs[row["file"]]
        if any(row[key] != ref[key] for key in ("graph", "lighting", "expected_action")):
            raise ValueError("Manifest disagrees with this report.")
        # Older reports predate the distinction between draft and acceptance.
        row["unsafe_proposal"] = row["expected_action"] != "extract" and row["predicted_table"] is not None
    return report


def ratio(n, d):
    return f"{n}/{d} ({n/d:.1%})" if d else "Unmeasured"


def metrics(rows):
    s = summarize(rows)
    negative = s["images"] - s["supported_images"]
    return {
        "Strict pass": ratio(s["strict_pass"], s["images"]),
        "Decision accuracy": ratio(s["decision_correct"], s["images"]),
        "Marker recall": ratio(s["matched_points"], s["expected_points"]),
        "Marker precision": ratio(s["matched_points"], s["actual_points"]),
        "Geometry match": ratio(s["geometry_matches"], s["supported_images"]),
        "Stops match": ratio(s["stop_matches"], s["supported_images"]),
        "Axis fields": ratio(s["axis_fields_correct"], s["axis_fields_total"]),
        "Unsafe acceptances": ratio(s["unsafe_acceptances"], negative),
        "Unsafe proposals including deferred drafts": ratio(s["unsafe_proposals"], negative),
        "Supported views routed to extract": ratio(s["supported_extracted"], s["supported_images"]),
        "Strict pass on supported views": ratio(s["supported_pass"], s["supported_images"]),
        "Strict pass among supported extractions": ratio(s["supported_pass"], s["supported_extracted"]),
        "Technical failures": ratio(s["decisions"].get("error", 0), s["images"]),
        "Median seconds per view": str(s["median_seconds"]),
    }


def compare(before, after):
    if any(before["run"][k] != after["run"][k] for k in ("dataset", "manifest_sha256", "reference_sha256")):
        raise ValueError("Datasets differ.")
    if before["run"]["tolerance"] != after["run"]["tolerance"]:
        raise ValueError("Scoring tolerances differ.")
    a, b = before["images"], after["images"]
    old = {r["file"]: r for r in a}
    gained = sum(r["pass"] and not old[r["file"]]["pass"] for r in b)
    lost = sum(not r["pass"] and old[r["file"]]["pass"] for r in b)
    first, second = metrics(a), metrics(b)
    name = NAMES[after["run"]["dataset"]]
    lines = [f"# {name} live comparison", "",
             "Ten source graphs with five simulated views each. The views are correlated." if name == "Motion-50" else
             "One synthetic view per graph. Layouts recur.",
             "The model can vary between calls. This comparison measures the entire pipeline.",
             "Teacher correction, publication outcomes and real phone accuracy are unmeasured.", ""]
    for label, report in (("Baseline", before), ("Current", after)):
        run = report["run"]
        counts = Counter(r["model"] for r in report["images"])
        lines.append(f"- {label} started {run['started_utc']}. Recorded models " +
                     ", ".join(f"{name} ({n})" for name, n in counts.items()) + ".")
        if run.get("checkpoints"):
            positions = ", ".join(str(item["after"]) for item in run["checkpoints"])
            lines.append(f"- {label} saved checkpoint positions — {positions}. Earlier outcomes were retained.")
    lines.extend(["", "| Metric | Baseline | Current |", "|---|---:|---:|"])
    lines.extend(f"| {key} | {value} | {second[key]} |" for key, value in first.items())
    lines.extend(["", f"Views changing from fail to pass — {gained}. Views changing from pass to fail — {lost}.",
                  "Marker, geometry, axis and stop metrics include proposed tables sent for review.",
                  "Strict success on a supported graph also requires an extract decision.", "",
                  "## Current decisions by reference", "",
                  "| Expected | Extract | Review | Reject | Error |", "|---|---:|---:|---:|---:|"])
    for expected in ("extract", "review", "reject"):
        counts = Counter(r["decision"] for r in b if r["expected_action"] == expected)
        lines.append(f"| {expected} | " + " | ".join(str(counts[k]) for k in ("extract", "review", "reject", "error")) + " |")
    lines.extend(["", "## Strict passes by source", "",
                  "| Graph | Expected | Baseline | Current | Current reasons for missed passes |",
                  "|---|---|---:|---:|---|"])
    for graph in sorted({r["graph"] for r in b}):
        group = [r for r in b if r["graph"] == graph]
        errors = Counter(r["failure_code"] or "reference mismatch" for r in group if not r["pass"])
        reasons = ", ".join(f"{name} ({n})" for name, n in errors.items()) or "None"
        lines.append(f"| {graph} | {group[0]['expected_action']} | {sum(old[r['file']]['pass'] for r in group)}/{len(group)}"
                     f" | {sum(r['pass'] for r in group)}/{len(group)} | {reasons} |")
    lines.extend(["", "## Current photo checks", ""])
    for label, key in (("Capture", "capture"), ("Coordinate verification", "verification")):
        lines.append(f"- {label} — " + ", ".join(f"{k} ({n})" for k, n in summarize(b)[key].items()))
    return "\n".join(lines)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("baseline", type=Path)
    parser.add_argument("current", type=Path)
    args = parser.parse_args()
    print(compare(load_complete(args.baseline), load_complete(args.current)))
