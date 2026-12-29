"""Independent synthetic motion examples. Generate locally before evaluation.

One OpenCV rendering per example. No Motion-100 templates, camera photos or
examples from the repository are used. Freeze these inputs before a run.
"""
import csv
import hashlib
import json
from pathlib import Path

import cv2
import numpy as np


# Distances in half kilometres at the specified minute marks.
CASES = [
    ([0, 2, 5, 8, 11], [0, 3, 3, 7, 8]),
    ([0, 1, 4, 7, 10, 12], [0, 0, 3, 3, 6, 10]),
    ([0, 3, 4, 6, 9], [0, 2, 5, 8, 8]),
    ([0, 2, 6, 8, 12], [0, 1, 4, 7, 9]),
    ([0, 3, 5, 7, 9, 11], [0, 4, 4, 4, 6, 9]),
    ([0, 1, 4, 8, 12], [0, 1, 5, 8, 10]),
    ([0, 2, 3, 6, 7, 10, 12], [0, 2, 2, 4, 7, 7, 9]),
    ([0, 4, 7, 10, 12], [0, 1, 2, 8, 8]),
    ([0, 1, 3, 8, 12], [0, 3, 6, 6, 7]),
    ([0, 2, 5, 6, 11], [0, 2, 3, 6, 8]),
    ([0, 3, 4, 9, 12], [0, 3, 7, 8, 10]),
    ([0, 2, 4, 8, 12], [0, 1, 6, 6, 9]),
]


def render(index, xs, ys):
    page = np.full((820, 1190, 3), 250, np.uint8)
    ink = (45, 30, 20)

    def text(label, x, y, size=.75):
        font = cv2.FONT_HERSHEY_SIMPLEX
        width = cv2.getTextSize(label, font, size, 2)[0][0]
        cv2.putText(page, label, (x-width//2, y), font, size, ink, 2, cv2.LINE_AA)

    text("Cycle route", 596, 50, 1)
    text("Distance (km)", 190, 108)
    text("Time (min)", 610, 783)
    for i in range(13):
        x = 118 + 81*i
        cv2.line(page, (x, 145), (x, 675), ink if not i else (165,)*3, 3 if not i else 1)
        if i % 2 == 0 and index != 8:
            text(str(i), x, 718)
    for i in range(11):
        y = 675 - 53*i
        cv2.line(page, (118, y), (1090, y), ink if not i else (165,)*3, 3 if not i else 1)
        if i % 2 == 0 and index != 9:
            text(str(i//2), 76, y+8)

    def line(values, color):
        points = np.int32([(118+81*x, 675-53*y) for x, y in zip(xs, values)])
        cv2.polylines(page, [points], False, color, 3, cv2.LINE_AA)
        for xy in points:
            cv2.circle(page, xy, 8, color, -1, cv2.LINE_AA)

    line(ys, (98, 48, 8))
    if index >= 10:
        line([0, 4, 5, 5, 6], (10, 50, 155))
    if index % 2:
        transform = cv2.getPerspectiveTransform(
            np.float32([[0, 0], [1189, 0], [0, 819], [1189, 819]]),
            np.float32([[27, 6], [1158, 24], [8, 780], [1171, 813]]))
        page = cv2.warpPerspective(page, transform, (1190, 820), borderValue=(250,)*3)
    return cv2.imencode(".jpg", page, [cv2.IMWRITE_JPEG_QUALITY, 86])[1].tobytes()


def build(folder):
    folder.mkdir(parents=True, exist_ok=False)
    refs, rows = [], []
    for i, (xs, ys) in enumerate(CASES):
        key = f"F{i+1:02}"
        action = "extract" if i < 8 else "review" if i < 10 else "reject"
        image = render(i, xs, ys)
        filename = key + ".jpg"
        (folder / filename).write_bytes(image)
        rows.append(dict(file=filename, graph=key, expected_action=action,
                         lighting="angled" if i % 2 else "diffuse",
                         sha256=hashlib.sha256(image).hexdigest()))
        series = {"A": [[x, y/2] for x, y in zip(xs, ys)]}
        if i >= 10:
            series["B"] = [[x, y/2] for x, y in zip(xs, [0, 4, 5, 5, 6])]
        flat = []
        for j in range(1, len(xs)):
            if ys[j] == ys[j-1]:
                if flat and flat[-1][1] == xs[j-1]:
                    flat[-1][1] = xs[j]
                else:
                    flat.append([xs[j-1], xs[j]])
        refs.append(dict(id=key, expected_action=action, x_unit="min", y_unit="km",
                         series=series, stops=flat, axes=dict(
                             x_max=12, y_max=5, x_major_tick=2, y_major_tick=1,
                             x_minor_tick=1, y_minor_tick=.5)))
    with (folder / "manifest.csv").open("w", newline="") as stream:
        writer = csv.DictWriter(stream, fieldnames=rows[0])
        writer.writeheader()
        writer.writerows(rows)
    (folder / "reference.json").write_text(json.dumps(refs, indent=2))


if __name__ == "__main__":
    build(Path(__file__).resolve().parents[1] / ".runtime" / "fresh-12")
