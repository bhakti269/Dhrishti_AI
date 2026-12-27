"""Local capture screening for printed, rectangular charts. No OCR or model calls."""
from dataclasses import dataclass
from typing import Literal

import cv2
import numpy as np
from PIL import Image


@dataclass(frozen=True)
class Quality:
    decision: Literal["ready", "check", "retake"]
    issues: list[str]
    contrast: float
    sharpness: float
    convergence: float | None
    width: int
    height: int


def convergence(gray: np.ndarray) -> float | None:
    """Compare long ruling angles across opposite thirds. Ignore isolated plot lines."""
    h, w = gray.shape
    edge = cv2.Canny(gray, 45, 120)
    size = min(h, w)
    found = cv2.HoughLinesP(edge, 1, np.pi / 360, max(25, size // 10),
                            minLineLength=max(30, size // 4), maxLineGap=max(3, size // 60))
    if found is None:
        return None
    families = [[], []]
    for x, y, xx, yy in found.reshape(-1, 4):
        angle = np.degrees(np.arctan2(float(yy-y), float(xx-x)))
        vertical = abs(yy-y) > abs(xx-x)
        slope = (angle - (90 if vertical else 0) + 90) % 180 - 90
        if abs(slope) > 30:
            continue
        position = (x+xx)/(2*w) if vertical else (y+yy)/(2*h)
        families[int(vertical)].append((position, slope))
    differences = []
    for lines in families:
        left = [a for p, a in lines if p < .35]
        right = [a for p, a in lines if p > .65]
        # Mixed directions on the same side usually include a plotted segment.
        if (len(left) >= 2 and len(right) >= 2 and
                np.median(np.abs(left - np.median(left))) < 4 and
                np.median(np.abs(right - np.median(right))) < 4):
            differences.append(abs(float(np.median(left) - np.median(right))))
    return round(max(differences), 1) if differences else None


def assess(image: Image.Image) -> Quality:
    """Use robust ink/paper range and edge strength before any automatic contrast boost."""
    gray = np.asarray(image.convert("L"))
    low, high = np.percentile(gray, [.3, 99.7])
    contrast = float(high-low)
    # Suppress sensor noise and measure peak local slope relative to the page's tonal range.
    smooth = cv2.GaussianBlur(gray, (3, 3), .65)
    dx = cv2.Sobel(smooth, cv2.CV_32F, 1, 0)
    dy = cv2.Sobel(smooth, cv2.CV_32F, 0, 1)
    strength = float(np.percentile(cv2.magnitude(dx, dy), 99.7)) / (4 * max(contrast, 1))
    angle = convergence(gray)
    issues = []
    if min(image.size) < 260:
        issues.append("small")
    if contrast < 65:
        issues.append("contrast")
    if contrast >= 20 and strength < .36:
        issues.append("blur")
    if angle is not None and angle >= 8:
        issues.append("perspective")
    blocked = contrast < 20 or min(image.size) < 130 or strength < .16
    return Quality("retake" if blocked else "check" if issues else "ready", issues,
                   round(contrast, 1), round(strength, 3), angle, *image.size)
