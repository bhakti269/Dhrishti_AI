"""Make a small graph-reading test set from PlotQA line plots.

PlotQA (Methani et al., 2020, https://github.com/NiteshMethani/PlotQA) is a
dataset of plots drawn from real data (World Bank and others), released
under CC-BY-4.0. Each plot comes with its true values, so we can score how
well Gemini reads a line graph.

We use a small copy of its test split from Hugging Face
(martinsinnona/plotqa_2k, file data/test-00000-of-00001-3a3c0034ede08ce7.parquet,
5.5 MB). It is an unofficial copy, so the script checks every plot it keeps.
Download it into backend/test-data/plotqa/raw/ (kept out of git), then run
from the backend folder (needs pyarrow: py -m pip install pyarrow):

    py -I scripts\\make_plotqa_set.py

It writes backend/test-data/plotqa/ with plot-01.png ... and answers.json,
in the same format as backend/my-photos, so scripts/try_folder.py can score it.
"""

import ast
import json
import sys
from pathlib import Path

import pyarrow.parquet as pq

BACKEND = Path(__file__).resolve().parent.parent
RAW = BACKEND / "test-data" / "plotqa" / "raw" / "plotqa_2k_test.parquet"
OUT = BACKEND / "test-data" / "plotqa"
HOW_MANY = 20
MIN_POINTS, MAX_POINTS = 4, 9  # like a textbook graph: a few readings
MAX_VALUE = 10_000  # bigger values get labels like 1e9, unlike a school graph
PNG_MAGIC = b"\x89PNG\r\n\x1a\n"


def line_plot(text: str):
    """The (x, y) readings of a single-line plot with numeric x, or None."""
    try:
        spec = ast.literal_eval(text)  # a Python literal, never code
        if spec.get("mark") != "line":
            return None
        points = [(float(v["x"]), float(v["y"])) for v in spec["data"]["values"]]
        labels = (spec["encoding"]["x"]["field"], spec["encoding"]["y"]["field"])
    except (ValueError, SyntaxError, KeyError, TypeError, AttributeError):
        return None
    xs = [x for x, _ in points]
    if not MIN_POINTS <= len(points) <= MAX_POINTS or xs != sorted(set(xs)):
        return None
    if max(abs(y) for _, y in points) > MAX_VALUE:
        return None
    return points, labels


def main() -> int:
    if not RAW.exists():
        print(f"First download the parquet file to {RAW} (see the top of this script).")
        return 1
    rows = pq.read_table(RAW).to_pylist()
    answers, kept = {}, 0
    for row in rows:
        found = line_plot(row["text"])
        image = (row.get("image") or {}).get("bytes") or b""
        if not found or not image.startswith(PNG_MAGIC):
            continue
        kept += 1
        name = f"plot-{kept:02d}.png"
        (OUT / name).write_bytes(image)
        points, (x_label, y_label) = found
        answers[name] = [[x, y] for x, y in points]
        print(f"{name}: {len(points)} readings, x = {x_label}, y = {y_label}")
        if kept == HOW_MANY:
            break
    (OUT / "answers.json").write_text(json.dumps(answers, indent=1), encoding="utf-8")
    (OUT / "SOURCE.txt").write_text(
        "Plots and values from PlotQA (Methani et al., WACV 2020), CC-BY-4.0:\n"
        "https://github.com/NiteshMethani/PlotQA\n"
        "Taken from the Hugging Face copy martinsinnona/plotqa_2k (test split).\n",
        encoding="utf-8",
    )
    print(f"\n{kept} line plots of {len(rows)} rows written to {OUT}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
