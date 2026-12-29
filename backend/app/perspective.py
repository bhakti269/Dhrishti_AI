"""Conservative planar correction for a single closed, regularly ruled plot."""
import logging

import cv2
import numpy as np

from .coordinate_check import detect_grid

log = logging.getLogger("drishti")


def _edge(contour, start, end):
    # Exclude corners, where axis tips, labels and marker disks can protrude.
    delta = end - start
    length = np.linalg.norm(delta)
    if length < 1:
        return None
    along = (contour - start) @ delta / length
    across = (contour - start) @ np.array([-delta[1], delta[0]]) / length
    segment = contour[(along > .08 * length) & (along < .92 * length) & (abs(across) < .04 * length)]
    if len(segment) < .7 * length:
        return None
    vx, vy, x, y = cv2.fitLine(segment, cv2.DIST_HUBER, 0, .01, .001).ravel()
    residual = (segment[:, 0] - x) * vy - (segment[:, 1] - y) * vx
    if np.mean(abs(residual) < 2.5) < .75:
        return None
    return np.array([vy, -vx, y * vx - x * vy])


def _frame(gray, threshold=12, size=5):
    h, w = gray.shape
    ink = cv2.adaptiveThreshold(gray, 255, cv2.ADAPTIVE_THRESH_MEAN_C, cv2.THRESH_BINARY_INV, 19, threshold)
    ink = cv2.morphologyEx(ink, cv2.MORPH_CLOSE, np.ones((size, size), np.uint8))
    contours, _ = cv2.findContours(ink, cv2.RETR_LIST, cv2.CHAIN_APPROX_NONE)
    candidates = []
    for contour in contours:
        if not .20 * gray.size < cv2.contourArea(contour) < .82 * gray.size:
            continue
        # A sparse grid can enclose large irregular gaps between faint lines.
        hull = cv2.approxPolyDP(contour, .017 * cv2.arcLength(contour, True), True)
        if len(hull) == 4 and cv2.isContourConvex(hull):
            candidates.append((contour, hull))
    if len(candidates) != 1:
        return None
    contour, hull = candidates[0]
    # Top left, top right, bottom right, bottom left.
    points = hull.reshape(4, 2).astype(np.float32)
    if cv2.contourArea(hull, oriented=True) < 0:
        points = points[::-1]
    points = np.roll(points, -points.sum(axis=1).argmin(), axis=0)
    lines = []
    for i, a in enumerate(points):
        b = points[(i + 1) % 4]
        dx, dy = abs(b - a)
        run, drift = (dx, dy) if i % 2 == 0 else (dy, dx)
        if drift > .25 * run:
            return None
        line = _edge(contour.reshape(-1, 2), a, b)
        if line is None:
            return None
        lines.append(line)
    corners = np.cross(np.roll(lines, 1, axis=0), lines)
    if np.any(abs(corners[:, 2]) < .8):
        return None
    quad = corners[:, :2] / corners[:, 2:]
    if np.any(quad < 4) or np.any(quad > [w - 4, h - 4]):
        return None
    return quad, contour


def _bow(contour, quad, width):
    """Estimate page bend from agreement between the top and bottom rulings."""
    x, y = contour.reshape(-1, 2).T
    profiles = []
    left, right = max(quad[0, 0], quad[3, 0]), min(quad[1, 0], quad[2, 0])
    if right-left < 200:
        return None
    columns = np.arange(width)
    t = np.clip((columns-left)/(right-left), 0, 1)
    for a, b in ((quad[0], quad[1]), (quad[3], quad[2])):
        baseline = np.interp(x, [a[0], b[0]], [a[1], b[1]])
        keep = (x > left+8) & (x < right-8) & (abs(y-baseline) < .035*(right-left))
        # Robust fit suppresses tick ends and protruding marker disks.
        for _ in range(3):
            if keep.sum() < .65*(right-left) or np.ptp(x[keep]) < .85*(right-left):
                return None
            poly = np.polyfit(t[x[keep]], y[keep], 3)
            keep &= abs(y-np.polyval(poly,t[x])) < 2.5
        curve = np.polyval(poly,t)
        profiles.append(curve - np.interp(t, [0, 1], np.polyval(poly, [0, 1])))
    if np.max(abs(profiles[0]-profiles[1])) > 3:
        return None
    bend = np.mean(profiles, axis=0)
    if not 4 <= np.max(abs(bend)) <= .035*(right-left) or np.max(abs(np.diff(bend))) > .22:
        return None
    return bend.astype(np.float32)


def _flatten(image, bend):
    h, w = image.shape[:2]
    x, y = np.meshgrid(np.arange(w, dtype=np.float32), np.arange(h, dtype=np.float32))
    return cv2.remap(image, x, y+bend, cv2.INTER_CUBIC, borderValue=(255, 255, 255))


def rectify(image: np.ndarray) -> np.ndarray | None:
    """Return corrected RGB pixels or None to retain the existing deskewed photo."""
    if min(image.shape[:2]) < 260:
        return None
    try:
        with np.errstate(divide="raise", invalid="raise", over="raise"):
            return _rectify(image)
    except (cv2.error, ArithmeticError):
        log.warning("Unable to rectify plot. Keeping deskewed photo.", exc_info=True)
        return None


def _rectify(image, allow_bend=True):
    gray = cv2.cvtColor(image, cv2.COLOR_RGB2GRAY)
    if detect_grid(gray, strict=True) is not None:
        return None
    quad = _frame(gray)
    if quad is None:
        quad = _frame(gray, size=3)
    if quad is None:
        quad = _frame(gray, 22)
    if quad is None:
        return None
    quad, contour = quad
    if allow_bend:
        bend = _bow(contour, quad, gray.shape[1])
        if bend is not None:
            flat = _flatten(image, bend)
            if detect_grid(cv2.cvtColor(flat, cv2.COLOR_RGB2GRAY), strict=True) is not None:
                return flat
            corrected = _rectify(flat, allow_bend=False)
            if corrected is not None:
                return corrected
    left, right = quad[[0, 3], 0].mean(), quad[[1, 2], 0].mean()
    top, bottom = quad[[0, 1], 1].mean(), quad[[2, 3], 1].mean()
    target = np.float32([[left, top], [right, top], [right, bottom], [left, bottom]])
    if np.max(abs(quad - target)) < .5:
        return None
    transform = cv2.getPerspectiveTransform(quad, target)
    # Fit the entire photo, including labels and units, into the original canvas.
    h, w = gray.shape
    frame = np.float32([[[0, 0], [w, 0], [w, h], [0, h]]])
    # Reject transforms with a pole on the page, even outside the plot.
    if np.any(frame[0] @ transform[2, :2] + transform[2, 2] <= 0):
        return None
    mapped = cv2.perspectiveTransform(frame, transform)[0]
    low, high = mapped.min(axis=0), mapped.max(axis=0)
    scale = min(np.array([w, h]) / (high - low))
    if not .75 < scale <= 1.15:
        return None
    shift = ([w, h] - (low + high) * scale) / 2
    transform = np.array([[scale, 0, shift[0]], [0, scale, shift[1]], [0, 0, 1]]) @ transform
    fixed = cv2.warpPerspective(image, transform, (w, h), flags=cv2.INTER_CUBIC, borderValue=(255, 255, 255))
    gray = cv2.cvtColor(fixed, cv2.COLOR_RGB2GRAY)
    grid = detect_grid(gray)
    if grid is None:
        return None
    xs, ys = grid
    # A regular patch elsewhere on the page is not evidence for this frame.
    expected = target[[0, 2]] * scale + shift
    measured = np.array([[xs[0], ys[0]], [xs[-1], ys[-1]]])
    if np.max(abs(expected - measured)) > 6:
        return None
    return fixed
