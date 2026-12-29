"""Independent image evidence for one dark, filled-marker series on a light regular grid.

Detect geometry before consulting the proposal. Numeric OCR can flag a
contradictory scale. Units and label semantics still require human review.
"""
import logging
import math

import cv2
import numpy as np

from .axis_ocr import scale_status
from .schemas import GraphTable, ImageCheck
from .validation import MAX_POINTS

log = logging.getLogger("drishti")


def _rulings(gray: np.ndarray, strict=False) -> list[int]:
    # Narrow dark lines against the local paper, capped so a bold title or
    # short black segment cannot dominate a faint line spanning most of the plot.
    ink = cv2.morphologyEx(gray, cv2.MORPH_BLACKHAT, np.ones((1, 15), np.uint8))
    profile = np.minimum(ink, 60).mean(axis=0)
    peaks = _regular_peaks(profile, .4)
    if peaks:
        return peaks
    sparse = _regular_peaks(profile, .36)
    if strict:
        return sparse if sparse and sparse[1]-sparse[0] >= .05*len(profile) else []
    # Minor rulings often have much less contrast than major divisions.
    best = []
    for threshold in (.36, .31, .26, .45, .52):
        peaks = _regular_peaks(profile, threshold, trim=True)
        if not best:
            best = peaks
        elif (len(peaks) > len(best) and (len(peaks)-1) % (len(best)-1) == 0
              and abs(peaks[0]-best[0]) <= 3 and abs(peaks[-1]-best[-1]) <= 3):
            best = peaks
    return best


def _regular_peaks(profile, strength, trim=False):
    ids = np.flatnonzero(profile >= max(10 if trim else 14, strength * profile.max()))
    groups = np.split(ids, np.flatnonzero(np.diff(ids) > 3) + 1)
    peaks = [int(g[profile[g].argmax()]) for g in groups if g.size]
    if trim:
        peaks = [round(np.average(g, weights=profile[g])) for g in groups if g.size]
    if trim and len(peaks) >= 7:
        # Page rules and underlined captions can span the plot. Exclude only
        # isolated outer strokes, never fill holes inside the measured grid.
        pitch = np.median(np.diff(peaks))
        for _ in range(3):
            if abs(peaks[1]-peaks[0]-pitch) > max(4, .12*pitch):
                peaks.pop(0)
            if abs(peaks[-1]-peaks[-2]-pitch) > max(4, .12*pitch):
                peaks.pop()
            if len(peaks) < 6:
                break
    if not 4 <= len(peaks) <= 201 or peaks[-1] - peaks[0] < len(profile) * .42:
        return []
    pitch = (peaks[-1] - peaks[0]) / (len(peaks) - 1)
    # Reject gaps, irregular scales, partial grids and converging lines.
    if pitch < 8 or any(abs(p - peaks[0] - i*pitch) > max(3, pitch*.08)
                                         for i, p in enumerate(peaks)):
        return []
    return peaks


def _centres(gray, bounds):
    x0, y0, x1, y1 = bounds
    # A disk has a thicker core than a stroke. Find peaks of the distance
    # from foreground to paper, collapsing plateaus into one centre.
    pad = 18
    left, top = max(x0-pad, 0), max(y0-pad, 0)
    region = gray[top:y1+pad, left:x1+pad]
    # Use local contrast so shadows do not turn faint grid lines into ink.
    paper = cv2.dilate(region, np.ones((25, 25), np.uint8))
    mask = (region < 145) & (region < paper * .62)
    distance = cv2.distanceTransform(mask.astype(np.uint8), cv2.DIST_L2, 5)
    # Characters just outside the axes may be thicker than a marker. Keep
    # their pixels for the distance transform, but exclude their centres.
    distance[:max(0, y0-top-3)] = 0
    distance[:, :max(0, x0-left-3)] = 0
    distance[y1-top+4:] = 0
    distance[:, x1-left+4:] = 0
    radius = float(distance.max())
    if radius < 4 or radius > min(x1-x0, y1-y0)*.055:
        return []
    kernel = np.ones((2*int(radius)+1,)*2, np.uint8)
    peaks = (distance >= max(4, .72*radius)) & (distance == cv2.dilate(distance, kernel))
    count, _, stats, centres = cv2.connectedComponentsWithStats(peaks.astype(np.uint8))
    if count > MAX_POINTS + 1:
        return []
    markers = []
    for i in range(1, count):
        x, y = map(round, centres[i])
        if max(stats[i, 2:4]) > radius or min(x, y, region.shape[1]-x, region.shape[0]-y) <= radius:
            return []
        # Reject thick continuous strokes and grid intersections without a disk.
        angles = np.arange(32) * (2*np.pi/32)
        r = distance[y, x] * 1.45
        ring = mask[np.rint(y+r*np.sin(angles)).astype(int).clip(0,region.shape[0]-1),
                      np.rint(x+r*np.cos(angles)).astype(int).clip(0,region.shape[1]-1)]
        if np.mean(ring) > .56:
            return []
        x, y = x + left, y + top
        if x0-3 <= x <= x1+3 and y0-3 <= y <= y1+3:
            markers.append((x,y))
    return sorted(markers)


def detect_grid(gray: np.ndarray, strict=False) -> tuple[list[int], list[int]] | None:
    xs, ys = _rulings(gray, strict), _rulings(gray.T, strict)
    if not xs or not ys:
        return None
    left, right, top, bottom = xs[0], xs[-1], ys[0], ys[-1]
    # Require long dark left/bottom axes, not just a patch of graph paper.
    if (left < 3 or bottom+3 >= gray.shape[0] or
            np.mean(gray[top:bottom, left-3:left+4].min(axis=1) < 145) < .8 or
            np.mean(gray[bottom-3:bottom+4, left:right].min(axis=0) < 145) < .8):
        return None
    return xs, ys


def _verify(gray: np.ndarray, table: GraphTable, grid) -> ImageCheck:
    if grid is None:
        return ImageCheck(state="unverified", reason="grid")
    xs, ys = grid
    left, right, top, bottom = xs[0], xs[-1], ys[0], ys[-1]
    bounds = (left, top, right, bottom)
    intervals = (len(xs)-1, len(ys)-1)
    evidence = dict(bounds=bounds, grid_intervals=intervals)
    for axis, n in zip((table.x_axis, table.y_axis), intervals):
        steps = (axis.max - axis.min) / axis.tick_step
        # Only whole major ticks and regular subdivisions are supported.
        if (steps < 1 or not math.isclose(steps, round(steps), abs_tol=1e-6)
                or n % round(steps) != 0):
            return ImageCheck(state="unverified", reason="scale", **evidence)
    markers = _centres(gray, bounds)
    if len(markers) < 2 or any(b[0]-a[0] < 5 for a,b in zip(markers, markers[1:])):
        return ImageCheck(state="unverified", reason="ambiguous", **evidence)

    if not (_label_support(gray, bounds, table.x_axis, False) and
            _label_support(gray, bounds, table.y_axis, True)):
        return ImageCheck(state="unverified", reason="scale", **evidence)

    if any(scale_status(gray, grid, axis, vertical) == "conflict"
           for vertical, axis in enumerate((table.x_axis, table.y_axis))):
        return ImageCheck(state="unverified", reason="scale", **evidence)

    def project(value, axis, lines):
        # A thick axis may shift the apparent endpoint by a few pixels.
        # Interpolate locally between actual strokes, including for fractional ticks.
        n = len(lines)-1
        index = (value-axis.min) / (axis.max-axis.min) * n
        k = max(0, min(n-1, math.floor(index)))
        pixel = lines[k] + (index-k)*(lines[k+1]-lines[k])
        tolerance = .1 * abs(lines[-1]-lines[0])/n
        # On a dense grid three pixels could span a quarter subdivision.
        # Allow that much rasterization error only at an actual grid line.
        if math.isclose(index, round(index), abs_tol=1e-7):
            tolerance = max(3, tolerance)
        return pixel, tolerance

    unused = set(markers)
    missing = []
    ascending_y = ys[::-1]
    for i, point in enumerate(table.points, 1):
        x, tx = project(point.x, table.x_axis, xs)
        y, ty = project(point.y, table.y_axis, ascending_y)
        candidates = [(a,b) for a,b in unused if abs(a-x) <= tx and abs(b-y) <= ty]
        if len(candidates) == 1:
            unused.remove(candidates[0])
        else:
            missing.append(i)
    return ImageCheck(state="suspicious" if missing or unused else "aligned", reason="markers",
                      markers=markers, unmatched_rows=missing, extra_markers=len(unused), **evidence)


def verify_image(png: bytes, table: GraphTable, problems: list[str]) -> ImageCheck:
    return image_evidence(png, table, problems)[0]


def image_evidence(png: bytes, table: GraphTable, problems: list[str]):
    """Return public evidence and temporary, pixel-only ruler positions."""
    if problems:
        return ImageCheck(state="unverified", reason="invalid"), None
    try:
        gray = cv2.imdecode(np.frombuffer(png, np.uint8), cv2.IMREAD_GRAYSCALE)
        if gray is not None:
            grid = detect_grid(gray)
            return _verify(gray, table, grid), grid
    except (cv2.error, ValueError, ArithmeticError):
        log.exception("Could not verify graph pixels")
    return ImageCheck(state="unverified", reason="unavailable"), None


def _label_support(gray, bounds, axis, vertical):
    """Require ink at multiple labelled ticks, without attempting to read digits."""
    left, top, right, bottom = bounds
    steps = round((axis.max-axis.min)/axis.tick_step)
    if steps < 2:
        return False
    hits = 0
    for i in range(1, steps+1):
        if vertical:
            y = round(bottom - (bottom-top)*i/steps)
            patch = gray[max(0, y-9):y+10, max(0, left-60):max(0, left-14)]
        else:
            x = round(left + (right-left)*i/steps)
            patch = gray[bottom+14:bottom+56, max(0, x-15):x+16]
        hits += int(np.count_nonzero(patch < 140) >= 12)
    return hits >= .6*steps


def reconstruct(table: GraphTable, check: ImageCheck, grid) -> GraphTable | None:
    """Refine a model draft only when all centres land on measured subdivisions.

    Never infer units, add or drop rows, or move a reading a full grid interval.
    Teacher edits and lock-time verification never invoke this function.
    """
    if not grid or check.reason != "markers" or len(check.markers) != len(table.points):
        return None
    xs, ys = grid
    ascending_y = ys[::-1]
    candidate = table.model_copy(deep=True)
    changes = []
    for i, (point, marker) in enumerate(zip(candidate.points, check.markers), 1):
        for name, pixel, lines in zip(("x", "y"), marker, (xs, ascending_y)):
            axis = getattr(table, name + "_axis")
            count = len(lines)-1
            pitch = abs(lines[-1]-lines[0])/count
            index = min(range(len(lines)), key=lambda k: abs(lines[k]-pixel))
            if abs(pixel-lines[index]) > min(4, .2*pitch):
                return None
            step = (axis.max-axis.min)/count
            value = round(axis.min + index*step, 10)
            raw = getattr(point, name)
            if math.isclose(value, raw, rel_tol=0, abs_tol=1e-9):
                continue
            if abs(value-raw) >= .95*step:
                return None
            changes.append(f"{i}{name} {raw:g} → {value:g}")
            setattr(point, name, value)
    if not changes:
        return None
    candidate.confidence_notes = (table.confidence_notes + " Grid estimates (row and axis): " +
                                  ", ".join(changes) + ". Check against the photo.").strip()
    return candidate
