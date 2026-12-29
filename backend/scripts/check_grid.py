"""Offline motion geometry diagnostic. No model calls or claims about AI accuracy."""
import argparse
import csv
import json
import sys
from collections import Counter
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.extraction_pipeline import checked_outcome
from app.images import prepare_image
from app.schemas import Axis, GraphTable, Point
from scripts.benchmark_extraction import DATASET, MOTION100, MOTION200, digest, verify_motion200


def reference_table(ref):
    axes = ref["axes"]

    def axis(name, label):
        return Axis(label=label, unit=ref[name + "_unit"], min=axes.get(name + "_min", 0),
                    max=axes[name + "_max"], tick_step=axes[name + "_major_tick"])

    return GraphTable(title="Reference", confidence_notes="",
                      x_axis=axis("x", "Time"), y_axis=axis("y", "Distance"),
                      points=[Point(x=x, y=y) for x, y in next(iter(ref["series"].values()))])


def diagnose(dataset=DATASET):
    refs = {r["id"]: r for r in json.loads((dataset / "reference.json").read_text())}
    counts = Counter()
    with (dataset / "manifest.csv").open(newline="") as f:
        for row in csv.DictReader(f):
            ref = refs[row["graph"]]
            if ref["expected_action"] != "extract":
                continue
            path = dataset / row["file"]
            if digest(path) != row["sha256"]:
                raise ValueError(f"Input changed: {path.name}")
            # No reference coordinates are available to the rectifier.
            image = prepare_image(path.read_bytes())
            counts["views"] += 1
            counts["corrected"] += int(image.before_rectification is not None)
            table = reference_table(ref)
            good = checked_outcome(table, image.png, image.rotated_by, "reference")
            counts["reference_aligned"] += int(good.image_check.state == "aligned")
            # A table with all its distances and axis labels doubled has exactly
            # the same projected markers. Only the printed numbers distinguish it.
            if good.image_check.state == "aligned":
                wrong_scale = table.model_copy(deep=True)
                wrong_scale.y_axis.min *= 2
                wrong_scale.y_axis.max *= 2
                wrong_scale.y_axis.tick_step *= 2
                for value in wrong_scale.points:
                    value.y *= 2
                check = checked_outcome(wrong_scale, image.png, image.rotated_by, "rescaled")
                counts["rescaled"] += 1
                counts["rescaled_flagged"] += int(check.image_check.reason == "scale")
            step = ref["axes"]["y_minor_tick"]
            for i, point in enumerate(table.points):
                wrong = table.model_copy(deep=True)
                wrong.points[i].y += step if point.y + step <= table.y_axis.max else -step
                result = checked_outcome(wrong, image.png, image.rotated_by, "shifted")
                if result.problems:
                    raise ValueError(f"Shift created invalid table at {path.name}, row {i+1}")
                counts["shifted"] += 1
                counts["localized"] += int(result.image_check.unmatched_rows == [i + 1])
                counts["false_alignment"] += int(result.image_check.state == "aligned")
    return dict(counts)


def motion200_diagnostic():
    """Isolate the verification gate by supplying exact supported tables offline."""
    verify_motion200(MOTION200)
    refs = {r["id"]: r for r in json.loads((MOTION200 / "reference.json").read_text())}
    counts = {}
    with (MOTION200 / "manifest.csv").open(newline="") as f:
        for row in csv.DictReader(f):
            ref = refs[row["graph"]]
            if ref["expected_action"] != "extract":
                continue
            path = MOTION200 / row["file"]
            if digest(path) != row["sha256"]:
                raise ValueError(f"Input changed: {path.name}")
            image = prepare_image(path.read_bytes())
            group = counts.setdefault(row["layout"], Counter())
            if image.quality.decision != "ready":
                group["capture"] += 1
                continue
            checked = checked_outcome(reference_table(ref), image.png, image.rotated_by, "reference")
            group[checked.failure_code or "aligned"] += 1
    return counts


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    group = parser.add_mutually_exclusive_group()
    group.add_argument("--motion-100", action="store_true")
    group.add_argument("--motion-200", action="store_true", help="Exact table diagnostic by layout only")
    args = parser.parse_args()
    result = motion200_diagnostic() if args.motion_200 else diagnose(MOTION100 if args.motion_100 else DATASET)
    print(json.dumps(result, indent=2))
