"""Offline Motion-50 geometry diagnostic. No model calls or claims about AI accuracy."""
import csv
import json
import sys
from collections import Counter
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.extraction_pipeline import checked_outcome
from app.images import prepare_image
from app.schemas import Axis, GraphTable, Point
from scripts.benchmark_extraction import DATASET, digest


def reference_table(ref):
    axes = ref["axes"]

    def axis(name, label):
        return Axis(label=label, unit=ref[name + "_unit"], min=axes.get(name + "_min", 0),
                    max=axes[name + "_max"], tick_step=axes[name + "_major_tick"])

    return GraphTable(title="Reference", confidence_notes="",
                      x_axis=axis("x", "Time"), y_axis=axis("y", "Distance"),
                      points=[Point(x=x, y=y) for x, y in next(iter(ref["series"].values()))])


def diagnose():
    refs = {r["id"]: r for r in json.loads((DATASET / "reference.json").read_text())}
    counts = Counter()
    with (DATASET / "manifest.csv").open(newline="") as f:
        for row in csv.DictReader(f):
            ref = refs[row["graph"]]
            if ref["expected_action"] != "extract":
                continue
            path = DATASET / row["file"]
            if digest(path) != row["sha256"]:
                raise ValueError(f"Input changed: {path.name}")
            # No reference coordinates are available to the rectifier.
            image = prepare_image(path.read_bytes())
            counts["views"] += 1
            counts["corrected"] += int(image.before_rectification is not None)
            table = reference_table(ref)
            good = checked_outcome(table, image.png, image.rotated_by, "reference")
            counts["reference_aligned"] += int(good.image_check.state == "aligned")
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


if __name__ == "__main__":
    print(json.dumps(diagnose(), indent=2))
