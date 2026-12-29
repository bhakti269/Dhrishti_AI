"""Local OCR for printed, non-negative decimal ticks on regular axes.

Digits are read without using the proposed values. Only a coherent run of
readings can contradict a scale. An uncertain read never supplies missing data.
"""
from functools import lru_cache
import math

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont


def _glyph(mask):
    x, y, w, h = cv2.boundingRect(mask)
    shape = cv2.resize(mask[y:y+h, x:x+w], (16, 24), interpolation=cv2.INTER_AREA)
    return shape.flatten().astype(np.float32) / 255


@lru_cache(maxsize=1)
def _templates():
    # OpenCV and Pillow provide baseline glyphs even on a headless machine.
    fonts = [ImageFont.load_default(size=28)]
    for name in ("DejaVuSans.ttf", "LiberationSerif-Regular.ttf", "Arial.ttf",
                 "Georgia.ttf", "Times New Roman.ttf", "Verdana.ttf"):
        try:
            fonts.append(ImageFont.truetype(name, 28))
        except OSError:
            continue
    samples = []
    for digit in "0123456789":
        variants = []
        for font in fonts:
            canvas = Image.new("L", (60, 60))
            ImageDraw.Draw(canvas).text((8, 8), digit, font=font, fill=255)
            variants.append(_glyph(np.asarray(canvas)))
        for weight in (1, 2):
            canvas = np.zeros((50, 50), np.uint8)
            cv2.putText(canvas, digit, (5, 35), cv2.FONT_HERSHEY_SIMPLEX, 1, 255, weight, cv2.LINE_AA)
            variants.append(_glyph(canvas))
        samples.append(variants)
    return np.asarray(samples)


def _read(patch):
    if min(patch.shape) < 8 or np.ptp(patch) < 65:
        return None
    _, mask = cv2.threshold(patch, 0, 255, cv2.THRESH_BINARY_INV | cv2.THRESH_OTSU)
    _, _, stats, _ = cv2.connectedComponentsWithStats(mask)
    boxes = sorted((int(x), int(y), int(w), int(h)) for x,y,w,h,area in stats[1:] if area >= 3)
    if not 1 <= len(boxes) <= 7:
        return None
    height = max(h for _,_,_,h in boxes)
    if height < 8:
        return None
    text = ""
    for x,y,w,h in boxes:
        if x == 0 or y == 0 or x+w >= patch.shape[1] or y+h >= patch.shape[0]:
            return None
        if h < .35*height and w < .35*height and text and "." not in text:
            text += "."
            continue
        if h < .7*height or w > height or w < 2:
            return None
        vector = _glyph(mask[y:y+h, x:x+w])
        scores = np.square(_templates()-vector).mean(axis=2).min(axis=1)
        a, b = scores.argsort()[:2]
        if scores[a] > .18 or scores[b]-scores[a] < .018:
            return None
        text += str(a)
    return None if text.endswith(".") else float(text)


def tick_readings(gray, grid, steps, vertical):
    """Read patches centred at labelled tick positions, excluding the axis ink."""
    xs, ys = grid
    lines = ys[::-1] if vertical else xs
    spacing = abs(lines[-1]-lines[0])/steps
    if spacing < 26 or steps > 32:
        return {}
    radius = min(19 if vertical else 42, int(.46*spacing))
    readings = {}
    for i in range(steps+1):
        k = lines[round(i*(len(lines)-1)/steps)]
        if vertical:
            x = xs[0]
            patch = gray[max(0,k-radius):k+radius, max(0,x-94):max(0,x-11)]
        else:
            y = ys[-1]
            patch = gray[y+11:y+54, max(0,k-radius):k+radius]
        value = _read(patch)
        if value is not None:
            readings[i] = value
    return readings


def scale_status(gray, grid, axis, vertical):
    """Require at least three consistent labels spanning half of the axis."""
    steps = round((axis.max-axis.min)/axis.tick_step)
    if axis.min < 0 or steps < 2:
        return "unknown"
    labels = tick_readings(gray, grid, steps, vertical)
    required = max(3, math.ceil(.7*len(labels)), math.ceil(.5*(steps+1)))
    if len(labels) < required:
        return "unknown"
    verdicts = set()
    for i, a in labels.items():
        for j, b in labels.items():
            if j-i < steps/2 or b <= a:
                continue
            slope = (b-a)/(j-i)
            origin = a-i*slope
            matches = sum(math.isclose(origin+k*slope, v, abs_tol=1e-7) for k,v in labels.items())
            if matches >= required:
                same = (math.isclose(origin, axis.min, abs_tol=1e-7)
                        and math.isclose(slope, axis.tick_step, abs_tol=1e-7))
                verdicts.add("confirmed" if same else "conflict")
    return verdicts.pop() if len(verdicts) == 1 else "unknown"
