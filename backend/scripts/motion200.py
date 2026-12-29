"""Create Motion-200 v1 once using Agg. This script never imports the extractor."""

import csv
import hashlib
import json
import random
from pathlib import Path

import cv2
import numpy as np

BASE = Path(__file__).resolve().parents[1]
DEST = BASE / "test-data/motion-200"
STYLES = (
    "ruled",
    "major_only",
    "dashed",
    "square",
    "fine_grid",
    "open_circle",
    "corners_only",
    "horizontal_only",
    "missing_scale",
    "unsupported",
)
VIEWS = ("front", "slanted", "gutter", "dim", "small")
SEED = 294671


def signature(points):
    # Collapse redundant points on straight pieces, then remove axis scale.
    path = []
    for x, y in points:
        while len(path) >= 2:
            (a, b), (c, d) = path[-2:]
            if abs((x - c) * (d - b) - (y - d) * (c - a)) > 1e-8:
                break
            path.pop()
        path.append((x, y))
    x0, y0 = path[0]
    width = max(x for x, y in path) - x0 or 1
    height = max(abs(y - y0) for x, y in path) or 1
    return tuple(
        (round((x - x0) / width, 6), round((y - y0) / height, 6)) for x, y in path
    )


def prior_shapes():
    """Frozen exclusion list keeps generation independent of local dataset availability."""
    archive = Path(__file__).with_name("motion200-prior.json")
    return {tuple(map(tuple, path)) for path in json.loads(archive.read_text())}


def collect_prior_shapes():
    seen = set()
    for folder in ("test-data/motion-50", "test-data/motion-100", ".runtime/fresh-12"):
        for ref in json.loads((BASE / folder / "reference.json").read_text()):
            for points in (ref.get("series") or {}).values():
                if points:
                    seen.add(signature(points))
    for points in json.loads(
        (BASE / "test-data/plotqa/answers.json").read_text()
    ).values():
        seen.add(signature(points))
    return seen


def sample(style, slot, rng, seen):
    kind = style
    if style == "unsupported":
        kind = ("two_series", "smooth_curve", "bar", "scatter")[slot // 5]
    missing = ("x" if slot < 10 else "y") if style == "missing_scale" else ""
    action = "reject" if style == "unsupported" else "review" if missing else "extract"
    for _ in range(500):
        xu, yu, dx, dy = rng.choice(
            [
                ("s", "m", 4, 8),
                ("min", "km", 3, 1),
                ("min", "m", 2, 80),
                ("h", "km", 1, 12),
                ("min", "km", 6, 2),
                ("s", "m", 10, 20),
                ("h", "km", 0.5, 15),
            ]
        )
        nx, ny = rng.randint(7, 11), rng.randint(6, 9)
        sub = {"major_only": 1, "horizontal_only": 1, "fine_grid": 4}.get(style, 2)
        mx, my = nx * sub, ny * sub
        n = rng.randint(4, min(10, mx, my + 1))
        stops = rng.choice([0, 1, 1, 2])
        flat = rng.sample(range(1, n), stops)
        xx = [0] + sorted(rng.sample(range(1, mx), n - 2)) + [mx]
        levels = iter(sorted(rng.sample(range(1, my + 1), n - 1 - stops)))
        yy = [0]
        for k in range(1, n):
            yy.append(yy[-1] if k in flat else next(levels))
        pts = [[x * dx / sub, y * dy / sub] for x, y in zip(xx, yy)]
        if kind == "smooth_curve":
            power = 1.6 + slot / 10
            pts = [
                [nx * dx * k / 150, ny * dy * (k / 150) ** power] for k in range(151)
            ]
        if kind == "bar":
            pts = [[k * dx, rng.randint(1, ny) * dy] for k in range(1, nx)]
        sig = signature(pts)
        if sig in seen or len(sig) < 3 or (kind == "corners_only" and len(sig) != n):
            continue
        seen.add(sig)
        series = {"A": pts}
        if kind == "two_series":
            series["B"] = [
                [0, 0],
                [dx * 2, dy * 3],
                [dx * (nx - 2), dy * 4],
                [dx * nx, dy * (ny - 1)],
            ]
        intervals = []
        for (a, b), (c, d) in zip(pts, pts[1:]):
            if b == d:
                if intervals and intervals[-1][1] == a:
                    intervals[-1][1] = c
                else:
                    intervals.append([a, c])
        return dict(
            kind=kind,
            layout=style,
            missing=missing,
            expected_action=action,
            x_unit=xu,
            y_unit=yu,
            series=series,
            stops=intervals if action == "extract" else None,
            axes=dict(
                x_min=0,
                y_min=0,
                x_max=nx * dx,
                y_max=ny * dy,
                x_major_tick=dx,
                y_major_tick=dy,
                x_minor_tick=dx / sub,
                y_minor_tick=dy / sub,
            ),
        )
    raise ValueError("No unique case")


def render(ref, view, rng):
    from matplotlib.figure import Figure
    from matplotlib.backends.backend_agg import FigureCanvasAgg
    from matplotlib.ticker import MultipleLocator, StrMethodFormatter

    fig = Figure(
        figsize=(rng.choice([9, 10, 11]), rng.choice([6.6, 7, 7.6])),
        dpi=132,
        facecolor=rng.choice(["#fffdfa", "#faf9f3", "#ffffff"]),
    )
    canvas = FigureCanvasAgg(fig)
    ax = fig.add_axes([0.155, 0.16, 0.776, 0.695])
    ax.set_facecolor(fig.get_facecolor())
    a, kind = ref["axes"], ref["kind"]
    family = rng.choice(["DejaVu Sans", "DejaVu Serif", "STIXGeneral"])
    for name, label, axis in [("x", "Time", ax.xaxis), ("y", "Distance", ax.yaxis)]:
        step = a[name + "_major_tick"]
        getattr(ax, "set_" + name + "lim")(0, a[name + "_max"])
        axis.set_major_locator(MultipleLocator(step))
        axis.set_major_formatter(StrMethodFormatter("{x:g}"))
        if a[name + "_minor_tick"] < step:
            axis.set_minor_locator(MultipleLocator(a[name + "_minor_tick"]))
        if ref["missing"] == name:
            axis.set_tick_params(which="major", label1On=False)
        axis.labelpad = 9
        axis.set_label_text(
            f"{label} ({ref[name + '_unit']})", fontsize=15, family=family
        )
        for tick in axis.get_ticklabels():
            tick.set_fontfamily(family)
            tick.set_fontsize(12)
    ax.tick_params(length=5, width=1.2)
    ax.set_axisbelow(True)
    ax.grid(
        True,
        which="major",
        axis="y" if kind == "horizontal_only" else "both",
        color="#929da5",
        linewidth=1,
        linestyle="--" if kind == "dashed" else "-",
    )
    if kind not in ("major_only", "horizontal_only"):
        ax.grid(True, which="minor", color="#b9c1c7", linewidth=0.7)
    for side in ("top", "right"):
        ax.spines[side].set_visible(
            kind not in ("horizontal_only", "major_only", "dashed")
        )
    for side in ("bottom", "left"):
        ax.spines[side].set_linewidth(1.6)
    title = rng.choice(
        [
            "Distance covered over time",
            "A trip along the canal",
            "Tracking a journey",
            "Motion on a straight road",
            "Distance travelled",
            "From the starting point",
        ]
    )
    if kind == "bar":
        title = "Distance in each interval"
    ax.set_title(
        title, family=family, fontsize=18, loc=rng.choice(["left", "center"]), pad=17
    )
    ink = rng.choice(["#081b3d", "#482564", "#183c30", "#191919", "#841e20"])
    for key, pts in ref["series"].items():
        x, y = zip(*pts)
        if kind == "bar":
            ax.bar(x, y, width=0.58 * a["x_major_tick"], color=ink)
            continue
        marker = {"square": "s", "corners_only": "None", "smooth_curve": "None"}.get(
            kind, "o"
        )
        color = ink if key == "A" else "#137bbc"
        ax.plot(
            x,
            y,
            marker=marker,
            markersize=rng.choice([7.5, 9, 10]),
            markeredgewidth=1.7,
            markerfacecolor="white" if kind == "open_circle" else color,
            clip_on=False,
            linestyle="None" if kind == "scatter" else "-",
            linewidth=2.1,
            color=color,
        )
    canvas.draw()
    bounds = ax.get_tightbbox(canvas.get_renderer())
    if not all(fig.bbox.contains(*point) for point in bounds.get_points()):
        raise ValueError(f"Clipped labels on {ref['id']}")
    for axis in (ax.xaxis, ax.yaxis):
        boxes = [
            tick.get_window_extent(canvas.get_renderer())
            for tick in axis.get_ticklabels()
        ]
        if any(a.overlaps(b) for a, b in zip(boxes, boxes[1:])):
            raise ValueError(f"Overlapping labels on {ref['id']}")
    rgb = np.asarray(canvas.buffer_rgba())[:, :, :3].copy()
    fig.clear()
    h, w = rgb.shape[:2]
    if view == "slanted":
        corners = np.float32([[0, 0], [w, 0], [w, h], [0, h]])
        dest = np.float32(
            [
                [0.06 * w, 0.06 * h],
                [0.975 * w, 0.02 * h],
                [0.93 * w, 0.94 * h],
                [0.025 * w, 0.985 * h],
            ]
        )
        if rng.getrandbits(1):
            dest[:, 0] = w - dest[[1, 0, 3, 2], 0]
        rgb = cv2.warpPerspective(
            rgb,
            cv2.getPerspectiveTransform(corners, dest),
            (w, h),
            borderValue=(222, 216, 204),
        )
    if view == "gutter":
        y, x = np.indices((h, w), np.float32)
        bend = (
            rng.choice([-1, 1])
            * rng.uniform(11, 24)
            * np.exp(-(((x / w - 0.29) / 0.21) ** 2))
        )
        rgb = cv2.remap(
            rgb,
            x,
            y + bend * (0.82 + 0.32 * y / h),
            cv2.INTER_LINEAR,
            borderMode=cv2.BORDER_REPLICATE,
        )
    if view == "dim":
        y, x = np.indices((h, w), np.float32)
        shade = 0.92 - 0.34 * np.exp(
            -(((x / w + 0.46 * y / h - rng.uniform(0.45, 1)) / 0.27) ** 2)
        )
        rgb = cv2.GaussianBlur((rgb * shade[:, :, None]).astype("uint8"), (5, 5), 0.82)
    if view == "small":
        rgb = cv2.resize(
            rgb, (round(w * 0.64), round(h * 0.64)), interpolation=cv2.INTER_AREA
        )
    return cv2.imencode(
        ".jpg",
        rgb[:, :, ::-1],
        [cv2.IMWRITE_JPEG_QUALITY, 68 if view == "small" else 90],
    )[1].tobytes()


def design():
    rng = random.Random(SEED)
    seen = prior_shapes()
    plan = [(style, k) for style in STYLES for k in range(20)]
    rng.shuffle(plan)
    cases = [sample(style, k, rng, seen) for style, k in plan]
    return cases, plan, rng


def build():
    cases, plan, rng = design()
    (DEST / "images").mkdir(parents=True, exist_ok=False)
    rows = []
    for number, (ref, (style, k)) in enumerate(zip(cases, plan), 1):
        key = f"H{number:03}"
        ref["id"] = key
        view = VIEWS[k % len(VIEWS)]
        data = render(ref, view, rng)
        name = "images/" + key + ".jpg"
        (DEST / name).write_bytes(data)
        rows.append(
            dict(
                file=name,
                graph=key,
                layout=style,
                kind=ref["kind"],
                lighting=view,
                expected_action=ref["expected_action"],
                sha256=hashlib.sha256(data).hexdigest(),
            )
        )
    with (DEST / "manifest.csv").open("w", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=rows[0])
        writer.writeheader()
        writer.writerows(rows)
    (DEST / "reference.json").write_text(json.dumps(cases, indent=2) + "\n")


if __name__ == "__main__":
    build()
