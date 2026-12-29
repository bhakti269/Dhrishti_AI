"""Recheck cached model proposals against the current photo pipeline without API calls."""
import argparse
import csv
import json
import sys
from collections import Counter
from dataclasses import dataclass
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.extraction_pipeline import checked_outcome, read_graph
from app.schemas import GraphTable
from scripts.benchmark_extraction import MOTION200, DATASET, FRESH, MOTION100, digest, prepare_image, score
from scripts.compare_extraction import load_complete


@dataclass
class Replay:
    proposal: GraphTable
    model: str

    def extract(self, png):
        return self.proposal, self.model


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("report", type=Path)
    args = parser.parse_args()
    report = load_complete(args.report)
    dataset = {"motion-200": MOTION200, "motion-50": DATASET, "drishti-motion-100-synthetic": MOTION100,
               "fresh-12": FRESH}[report["run"]["dataset"]]
    with (dataset / "manifest.csv").open(newline="") as f:
        inputs = {r["file"]: r for r in csv.DictReader(f)}
    refs = {r["id"]: r for r in json.loads((dataset / "reference.json").read_text())}
    rows = report["images"]
    after, refined, states = [], [], Counter()
    for row in rows:
        entry = inputs[row["file"]]
        path = dataset / entry["file"]
        if not path.resolve().is_relative_to(dataset.resolve()) or digest(path) != entry["sha256"]:
            parser.error(f"Image identity mismatch for {path.name}")
        table = row.get("original_table") or row["predicted_table"]
        if table is None:
            after.append(row)
            refined.append(row)
            states["no proposal"] += 1
            continue
        image = prepare_image(path.read_bytes())
        reader = Replay(GraphTable.model_validate(table), row["model"])
        result = checked_outcome(reader.proposal, image.png, image.rotated_by, reader.model)
        updated = read_graph(reader, image.png, image.rotated_by, reader.model)
        refined.append(score(refs[entry["graph"]], updated))
        states[result.image_check.state] += 1
        after.append(score(refs[entry["graph"]], result))
    print("Cached proposals only", dict(states))
    for name, group in (("Original", rows), ("Verification only", after), ("With reconstruction", refined)):
        negative = [r for r in group if r["expected_action"] != "extract"]
        extracted = [r for r in group if r["decision"] == "extract"]
        print(name, "strict", sum(r["pass"] for r in group), "/", len(group),
              "unsafe", sum(r["unsafe_acceptance"] for r in negative), "/", len(negative),
              "correct among extracted", sum(r["pass"] for r in extracted), "/", len(extracted))
    print("Review/reject inputs with proposals", sum(r["unsafe_proposal"] for r in rows))
    for label, passed in (("Gained", True), ("Lost", False)):
        print(label, [r["graph"] for r, f in zip(rows, refined) if r["pass"] != f["pass"] and f["pass"] == passed])


if __name__ == "__main__":
    main()
