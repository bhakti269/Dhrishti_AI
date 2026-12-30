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


def _ink(gray):
    # Use local contrast so shadows do not turn faint grid lines into ink.
    paper = cv2.dilate(gray, np.ones((25, 25), np.uint8))
    return (gray < 145) & (gray < paper * .62)


def _fill_rings(mask, largest, frame):
    """Fill small round holes, so a hollow circle can be measured like a solid one.

    Slivers where strokes cross are not round and stay open. An axis can cut a
    circle into pieces, so any small hole right beside the frame is filled.
    """
    x0, y0, x1, y1 = frame
    _, labels, stats, _ = cv2.connectedComponentsWithStats((~mask).astype(np.uint8), connectivity=4)
    x, y, w, h, area = stats.T
    fill = area / (w * h)
    small = (w <= largest) & (h <= largest)
    is_round = (w >= 4) & (h >= 4) & (abs(w - h) <= .3 * np.maximum(w, h)) & (fill > .66) & (fill < .94)
    edge = np.minimum.reduce([abs(x - x0), abs(x + w - x0), abs(x - x1), abs(x + w - x1),
                              abs(y - y0), abs(y + h - y0), abs(y - y1), abs(y + h - y1)]) <= 5
    keep = small & (is_round | edge)
    keep[0] = False  # the ink itself
    return mask | keep[labels]


def _centres(gray, bounds, hollow=False):
    x0, y0, x1, y1 = bounds
    # A disk has a thicker core than a stroke. Find peaks of the distance
    # from foreground to paper, collapsing plateaus into one centre.
    pad = 18
    left, top = max(x0-pad, 0), max(y0-pad, 0)
    region = gray[top:y1+pad, left:x1+pad]
    mask = _ink(region)
    if hollow:
        mask = _fill_rings(mask, min(x1-x0, y1-y0)*.05, (x0-left, y0-top, x1-left, y1-top))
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


def _ticks(gray, rows):
    """Regular tick marks below the bottom axis, for plots without vertical rulings.

    The left axis stands in for the first tick, which a dot at the origin can cover.
    """
    top, bottom = rows[0], rows[-1]
    strip = gray[bottom+3:bottom+7]
    if strip.shape[0] < 4:
        return []
    solid = np.flatnonzero(np.mean(gray[top:bottom] < 145, axis=0) >= .8)
    if not solid.size:
        return []
    left = round(solid[solid <= solid[0]+6].mean())
    ink = cv2.morphologyEx(strip, cv2.MORPH_BLACKHAT, np.ones((1, 15), np.uint8))
    profile = np.minimum(ink, 60).mean(axis=0)
    ids = np.flatnonzero(profile >= max(14, .4*profile.max()))
    groups = [g for g in np.split(ids, np.flatnonzero(np.diff(ids) > 3) + 1) if g.size]
    marks = [round(g.mean()) for g in groups if g[0] > left+14 and len(g) <= 8]
    # Judge the spacing with the same rule as printed rulings.
    even = np.zeros(len(profile))
    even[[left, *marks]] = 60
    return _regular_peaks(even, .4)


def detect_grid(gray: np.ndarray, strict=False, ticks=False) -> tuple[list[int], list[int]] | None:
    xs, ys = _rulings(gray, strict), _rulings(gray.T, strict)
    if ticks and ys and not xs:
        xs = _ticks(gray, ys)
    if not xs or not ys:
        return None
    left, right, top, bottom = xs[0], xs[-1], ys[0], ys[-1]
    # Require long dark left/bottom axes, not just a patch of graph paper.
    if (left < 3 or bottom+3 >= gray.shape[0] or
            np.mean(gray[top:bottom, left-3:left+4].min(axis=1) < 145) < .8 or
            np.mean(gray[bottom-3:bottom+4, left:right].min(axis=0) < 145) < .8):
        return None
    return xs, ys


def _strokes(gray):
    """How dark the darkest nearby stroke is, from 0 (paper) to 1 (black).

    Averaging over three pixels keeps the plotted line and fades thin rulings.
    """
    paper = cv2.dilate(gray, np.ones((25, 25), np.uint8)).astype(np.float32)
    dark = cv2.erode(cv2.blur(gray, (3, 3)), np.ones((5, 5), np.uint8))
    return 1 - dark / np.maximum(paper, 1)


def _joined(gray, bounds, markers):
    """Length and visible share of the stroke between each pair of neighbouring markers."""
    x0, y0, x1, y1 = bounds
    dark = _strokes(gray)
    clear = max(8, .02*min(x1-x0, y1-y0))  # leave out the markers themselves
    pieces = []
    for (ax, ay), (bx, by) in zip(markers, markers[1:]):
        length = math.hypot(bx-ax, by-ay)
        if length < 2*clear + 6 or min(ay, by) > y1-5:
            continue  # too short to see, or hidden by the bottom axis
        t = np.arange(clear, length-clear, 2) / length
        xs, ys = np.rint(ax+t*(bx-ax)).astype(int), np.rint(ay+t*(by-ay)).astype(int)
        pieces.append((length, float(np.mean(dark[ys, xs] > .35))))
    return pieces


def _runs_on(mask, bounds, end, other):
    """True when the ink continues past the proposed end of an unmarked line."""
    x0, y0, x1, y1 = bounds
    if not x0+5 < end[0] < x1-5:
        return False  # the line stops at the frame; only the grid goes on
    angles = np.arange(0, 2*np.pi, .06)
    back = math.atan2(other[1]-end[1], other[0]-end[0])
    away = np.abs((angles-back+np.pi) % (2*np.pi) - np.pi) > .6
    for r in (11, 15):
        x = np.rint(end[0]+r*np.cos(angles[away])).astype(int)
        y = np.rint(end[1]+r*np.sin(angles[away])).astype(int)
        inside = (x > x0+5) & (x < x1-5) & (y > y0+5) & (y < y1-5)
        if np.count_nonzero(mask[y[inside], x[inside]]) >= 2:
            return True
    return False


def _other_lines(gray, grid, corners):
    """True when strong strokes remain after taking away the proposed line and the grid."""
    xs, ys = map(np.asarray, grid)
    dark = (_strokes(gray) > .35).astype(np.uint8)
    cv2.polylines(dark, [np.rint(corners).astype(np.int32)], False, 0, 25)
    across, down = np.arange(xs[0]+9, xs[-1]-9), np.arange(ys[0]+9, ys[-1]-9)
    across = across[np.abs(across[:, None]-xs).min(axis=1) > 4]
    down = down[np.abs(down[:, None]-ys).min(axis=1) > 4]
    # A grid so fine that it leaves little paper cannot show that the line is alone.
    if len(across) < .3*(xs[-1]-xs[0]) or len(down) < .3*(ys[-1]-ys[0]):
        return True
    return np.mean(dark[np.ix_(down, across)].any(axis=0)) > .1


def _follows_line(gray, grid, corners):
    """True when an unmarked line runs exactly through the proposed corners.

    Every interior reading must be a clear bend, because a reading in the middle
    of a straight piece leaves nothing on the page to check it against.
    """
    xs, ys = grid
    bounds = x0, y0, x1, y1 = xs[0], ys[0], xs[-1], ys[-1]
    turns = []
    for a, b, c in zip(corners, corners[1:], corners[2:]):
        turn = math.degrees(math.atan2(c[1]-b[1], c[0]-b[0]) - math.atan2(b[1]-a[1], b[0]-a[0]))
        if abs(turn) < 5:
            return False
        turns.append(turn)
    # Readings along a smooth curve all bend the same way. Do not accept those.
    if not turns or (len(turns) >= 3 and (min(turns) > 0 or max(turns) < 0)):
        return False
    # The bottom axis or top frame can hide a flat piece before the first reading or after the last.
    hidden = [not y0+5 < y < y1-5 for _, y in (corners[0], corners[-1])]
    if (hidden[0] and corners[0][0] > x0+5) or (hidden[1] and corners[-1][0] < x1-5):
        return False
    mask = _ink(gray)
    limit = max(2.5, .004*min(x1-x0, y1-y0))
    for (ax, ay), (bx, by) in zip(corners, corners[1:]):
        length = math.hypot(bx-ax, by-ay)
        nx, ny = -(by-ay)/length, (bx-ax)/length
        offsets, looked = [], 0
        for along in np.arange(6, length-6, 2):
            x, y = ax+(bx-ax)*along/length, ay+(by-ay)*along/length
            if x < x0+6 or y > y1-6:
                continue  # the axes are dark too
            looked += 1
            across = np.arange(-8, 9)
            hits = across[mask[np.clip(np.rint(y+across*ny).astype(int), 0, mask.shape[0]-1),
                               np.clip(np.rint(x+across*nx).astype(int), 0, mask.shape[1]-1)]]
            if hits.size and np.ptp(hits) <= 9:
                offsets.append(hits.mean())
        if looked < 5 or len(offsets) < .85*looked:
            return False
        # A slight bend that was left out shows as a small bulge anywhere along the piece.
        width = min(7, len(offsets))
        if np.max(np.abs(np.convolve(offsets, np.ones(width)/width, "valid"))) > limit:
            return False
    return not (_other_lines(gray, grid, corners) or
                _runs_on(mask, bounds, corners[0], corners[1]) or
                _runs_on(mask, bounds, corners[-1], corners[-2]))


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
    def unclear(found):
        return len(found) < 2 or any(b[0]-a[0] < 5 for a, b in zip(found, found[1:]))

    markers = _centres(gray, bounds)
    if unclear(markers):
        markers = _centres(gray, bounds, hollow=True)
    unmarked = len(markers) < 2
    if not unmarked and unclear(markers):
        return ImageCheck(state="unverified", reason="ambiguous", **evidence)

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

    if unmarked:
        # No dots to compare. The line itself must pass through every proposed corner.
        corners = [(project(p.x, table.x_axis, xs)[0], project(p.y, table.y_axis, ys[::-1])[0])
                   for p in table.points]
        if not _follows_line(gray, grid, corners):
            return ImageCheck(state="unverified", reason="ambiguous", **evidence)

    if not (_label_support(gray, bounds, table.x_axis, False) and
            _label_support(gray, bounds, table.y_axis, True)):
        return ImageCheck(state="unverified", reason="scale", **evidence)

    if any(scale_status(gray, grid, axis, vertical) == "conflict"
           for vertical, axis in enumerate((table.x_axis, table.y_axis))):
        return ImageCheck(state="unverified", reason="scale", **evidence)

    if unmarked:
        return ImageCheck(state="aligned", reason="markers", **evidence)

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
    pieces = _joined(gray, bounds, markers)
    if min((share for _, share in pieces), default=0) < .85:
        # Weigh the pieces by length, because a flat pair can lie on a dark ruling.
        seen = sum(length for length, _ in pieces)
        bare = seen > .15*(right-left) and sum(n*share for n, share in pieces) < .3*seen
        # Shadows can look like dots, so only call it unjoined when every dot is a reading.
        reason = "unjoined" if bare and not missing and not unused else "ambiguous"
        return ImageCheck(state="unverified", reason=reason, markers=markers, **evidence)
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
            grid = detect_grid(gray, ticks=True)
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
