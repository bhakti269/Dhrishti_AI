"""Check and clean an uploaded graph photo before it goes to the model."""

import io
import math
from dataclasses import dataclass

import numpy as np
from PIL import Image, ImageChops, ImageFilter, ImageOps, ImageStat, UnidentifiedImageError

from .coordinate_check import detect_grid
from .perspective import rectify
from .capture import Quality, assess

MAX_BYTES = 10 * 1024 * 1024  # 10 MB
MAX_SIDE = 1600  # pixels; enough detail to read a textbook graph
ALLOWED_FORMATS = {"JPEG", "PNG", "WEBP"}
MAX_TILT = 10.0  # degrees; a phone photo of a page is rarely tilted more
MIN_TILT_TO_FIX = 0.5  # degrees; smaller tilts are left alone
MAX_LEAN = 8.0  # degrees; how far the lines at one side of the page may lean
MIN_LEAN_TO_FIX = 0.4  # degrees; smaller leans are left alone
MIN_GAIN = 1.2  # the lines must get at least this many times sharper, or the page is left as it is

# Refuse "image bombs": tiny files that unpack into huge images.
Image.MAX_IMAGE_PIXELS = 50_000_000


class ImageError(ValueError):
    """The upload is not an image we can use."""


@dataclass
class PreparedImage:
    png: bytes
    quality: Quality
    rotated_by: float  # degrees turned to straighten it (0 when it was straight)
    flattened: bool = False  # True when a photo taken at an angle was flattened
    before_rectification: bytes | None = None


def _line_sharpness(gray: Image.Image) -> float:
    """How sharply the image changes from one row to the next.

    Grid lines, axes and text lines are horizontal on a straight page, so
    each row is either mostly ink or mostly paper and the row averages jump.
    On a tilted page every row cuts across the lines and the averages blur.
    """
    rows = list(gray.resize((1, gray.height), Image.BOX).get_flattened_data())
    return sum((a - b) ** 2 for a, b in zip(rows, rows[1:]))


def _steps(start: float, stop: float, step: float) -> list[float]:
    count = int(round((stop - start) / step))
    return [round(start + i * step, 2) for i in range(count + 1)]


def estimate_tilt(img: Image.Image) -> float:
    """The angle (degrees, anticlockwise) that makes the page's lines horizontal."""
    gray = img.convert("L")
    gray.thumbnail((600, 600))
    fill = int(ImageStat.Stat(gray).mean[0])

    def score(angle: float) -> float:
        return _line_sharpness(gray.rotate(angle, resample=Image.BILINEAR, fillcolor=fill))

    coarse = max(_steps(-MAX_TILT, MAX_TILT, 1.0), key=score)
    fine = max(_steps(coarse - 1.0, coarse + 1.0, 0.1), key=score)
    return round(fine, 1)


def _warp_coefficients(size: tuple[int, int], leans: tuple[float, float, float, float]) -> list[float]:
    """Pillow's PERSPECTIVE numbers that make four leaning sides level and upright.

    `leans` are the angles (degrees) of the lines near the top, bottom, left and
    right edges. Each result pixel is looked up in the leaning original.
    """
    w, h = size
    top, bottom = (math.tan(math.radians(a)) * w / 2 for a in leans[:2])
    left, right = (math.tan(math.radians(a)) * h / 2 for a in leans[2:])
    # Where the four corners of the flat page are in the photo.
    (x0, y0), (x1, y1), (x2, y2), (x3, y3) = (
        (left, -top), (w + right, top), (w - right, h + bottom), (-left, h - bottom))
    # The projective map from a unit square to those corners (Heckbert, 1989).
    dx1, dx2, sx = x1 - x2, x3 - x2, x0 - x1 + x2 - x3
    dy1, dy2, sy = y1 - y2, y3 - y2, y0 - y1 + y2 - y3
    det = dx1 * dy2 - dx2 * dy1
    g, k = (sx * dy2 - dx2 * sy) / det, (dx1 * sy - sx * dy1) / det
    return [(x1 - x0 + g * x1) / w, (x3 - x0 + k * x3) / h, x0,
            (y1 - y0 + g * y1) / w, (y3 - y0 + k * y3) / h, y0, g / w, k / h]


def _flatten(img: Image.Image, leans: tuple[float, float, float, float]) -> Image.Image:
    """Make the leaning sides level and upright, with room so no edge of the page is cut off."""
    a, b, c, d, e, f, g, k = _warp_coefficients(img.size, leans)
    room = math.ceil(math.tan(math.radians(max(map(abs, leans)))) * max(img.size) / 2)
    # The same map, with the result moved `room` pixels right and down.
    scale = 1 - (g + k) * room
    moved = [a, b, c - (a + b) * room, d, e, f - (d + e) * room, g, k]
    return img.transform((img.width + 2 * room, img.height + 2 * room), Image.PERSPECTIVE,
                         [n / scale for n in moved], resample=Image.BICUBIC, fillcolor=(255, 255, 255))


def _ink(img: Image.Image, tilt: float) -> Image.Image:
    """The dark marks of a photo, turned by `tilt`, without its lighting.

    Paper becomes black, so the empty corners that turning adds have no edge
    that could be mistaken for a line on the page.
    """
    gray = img.convert("L")
    gray.thumbnail((800, 800))
    ink = ImageChops.subtract(gray.filter(ImageFilter.BoxBlur(12)), gray)
    return ink.rotate(tilt, resample=Image.BILINEAR, expand=True, fillcolor=0) if tilt else ink


def estimate_leans(img: Image.Image, tilt: float = 0.0) -> tuple[float, float, float, float] | None:
    """How the lines lean near the top, bottom, left and right once `img` is turned by `tilt`.

    A page photographed at an angle has grid lines that are not parallel, so
    turning the photo cannot make them all level. We try different leans and keep
    the ones that make rows (level lines) and columns (upright lines) sharpest.
    None means the page is already flat, or there are too few lines to be sure.
    """
    ink = _ink(img, tilt)
    sizes = {}
    for side in (200, 300, 600):
        small = ink.copy()
        small.thumbnail((side, side))
        # A light blur, so an untouched picture has no unfair advantage over a warped one.
        sizes[side] = small.filter(ImageFilter.GaussianBlur(0.8))
    leans = [0.0, 0.0, 0.0, 0.0]

    def score(side: int, tried: list[float], upright: bool) -> float:
        gray = sizes[side]
        flat = gray.transform(gray.size, Image.PERSPECTIVE, _warp_coefficients(gray.size, tried),
                              resample=Image.BILINEAR, fillcolor=0)
        return _line_sharpness(flat.transpose(Image.TRANSPOSE) if upright else flat)

    def search(side: int, reach: float, step: float) -> None:
        for first in (0, 2):  # level lines, then upright lines
            a0, b0 = leans[first], leans[first + 1]
            pairs = [(a, b) for a in _steps(a0 - reach, a0 + reach, step)
                     for b in _steps(b0 - reach, b0 + reach, step) if max(abs(a), abs(b)) <= MAX_LEAN]
            leans[first:first + 2] = max(pairs, key=lambda pair: score(
                side, leans[:first] + list(pair) + leans[first + 2:], upright=first == 2))

    search(200, MAX_LEAN, 1.0)
    search(300, 1.0, 0.5)
    search(300, 1.0, 0.5)  # again: each pair of sides changes the other a little
    search(600, 0.4, 0.2)
    search(600, 0.2, 0.1)

    # Flatten only when it clearly sharpens the lines, and never on a search that
    # ran into its limit: a wrong correction would be worse than none.
    size = max(map(abs, leans))
    if size < MIN_LEAN_TO_FIX or size >= MAX_LEAN:
        return None
    gain = 1.0
    for first in (0, 2):
        without = leans[:first] + [0.0, 0.0] + leans[first + 2:]
        gain *= score(600, leans, upright=first == 2) / (score(600, without, upright=first == 2) or 1.0)
    return tuple(leans) if gain >= MIN_GAIN else None


def capture_image(data: bytes, crop: tuple[int, int, int, int] | None = None) -> Image.Image:
    """Crop percentages refer to the upright image, before downsampling."""

    if not data:
        raise ImageError("The file is empty.")
    if len(data) > MAX_BYTES:
        raise ImageError("The image is larger than 10 MB.")
    try:
        img = Image.open(io.BytesIO(data))
        img.load()
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError) as exc:
        raise ImageError("The file is not a readable image.") from exc
    if img.format not in ALLOWED_FORMATS:
        raise ImageError("Please upload a JPEG, PNG or WEBP image.")

    img = ImageOps.exif_transpose(img).convert("RGB")
    if crop is not None:
        left, top, right, bottom = crop
        if not (0 <= left < right <= 100 and 0 <= top < bottom <= 100):
            raise ImageError("Invalid crop.")
        box = tuple(round(value * img.size[i % 2] / 100) for i, value in enumerate(crop))
        if box[2] <= box[0] or box[3] <= box[1]:
            raise ImageError("Invalid crop.")
        img = img.crop(box)
    img.thumbnail((MAX_SIDE, MAX_SIDE))
    return img


def _png(img: Image.Image) -> bytes:
    out = io.BytesIO()
    img.save(out, format="PNG", optimize=True)
    return out.getvalue()


def prepare_image(data: bytes, crop: tuple[int, int, int, int] | None = None) -> PreparedImage:
    img = capture_image(data, crop)
    quality = assess(img)
    tilt = estimate_tilt(img)
    if abs(tilt) < MIN_TILT_TO_FIX:
        tilt = 0.0
    if tilt:
        img = img.rotate(tilt, resample=Image.BICUBIC, expand=True, fillcolor=(255, 255, 255))
        img.thumbnail((MAX_SIDE, MAX_SIDE))
    img = ImageOps.autocontrast(img, cutoff=1)
    if quality.decision != "retake":
        corrected = rectify(np.asarray(img))
        if corrected is not None:
            return PreparedImage(png=_png(Image.fromarray(corrected)), quality=quality,
                                 rotated_by=tilt, flattened=True, before_rectification=_png(img))
        # A page with open rulings may lack a detectable plot boundary.
        # Use the general page method only when the grid method abstains.
        if detect_grid(np.asarray(img.convert("L"))) is None:
            leans = estimate_leans(img)
            if leans:
                flat = _flatten(img, leans)
                flat.thumbnail((MAX_SIDE, MAX_SIDE))
                return PreparedImage(png=_png(flat), quality=quality, rotated_by=tilt,
                                     flattened=True, before_rectification=_png(img))
    return PreparedImage(png=_png(img), quality=quality, rotated_by=tilt)
