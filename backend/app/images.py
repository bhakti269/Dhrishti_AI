"""Check and clean an uploaded graph photo before it goes to the model."""

import io
from dataclasses import dataclass

import numpy as np
from PIL import Image, ImageOps, ImageStat, UnidentifiedImageError

from .perspective import rectify
from .capture import Quality, assess

MAX_BYTES = 10 * 1024 * 1024  # 10 MB
MAX_SIDE = 1600  # pixels; enough detail to read a textbook graph
ALLOWED_FORMATS = {"JPEG", "PNG", "WEBP"}
MAX_TILT = 10.0  # degrees; a phone photo of a page is rarely tilted more
MIN_TILT_TO_FIX = 0.5  # degrees; smaller tilts are left alone

# Refuse "image bombs": tiny files that unpack into huge images.
Image.MAX_IMAGE_PIXELS = 50_000_000


class ImageError(ValueError):
    """The upload is not an image we can use."""


@dataclass
class PreparedImage:
    png: bytes
    quality: Quality
    rotated_by: float  # degrees turned to straighten it (0 when it was straight)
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
    if abs(tilt) >= MIN_TILT_TO_FIX:
        img = img.rotate(tilt, resample=Image.BICUBIC, expand=True, fillcolor=(255, 255, 255))
        img.thumbnail((MAX_SIDE, MAX_SIDE))
    else:
        tilt = 0.0

    img = ImageOps.autocontrast(img, cutoff=1)

    corrected = rectify(np.asarray(img)) if quality.decision != "retake" else None
    if corrected is None:
        return PreparedImage(png=_png(img), quality=quality, rotated_by=tilt)
    return PreparedImage(png=_png(Image.fromarray(corrected)), quality=quality,
                         rotated_by=tilt, before_rectification=_png(img))
