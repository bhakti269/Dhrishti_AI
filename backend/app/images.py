"""Check and clean an uploaded graph photo before it goes to the model."""

import io

from PIL import Image, ImageOps, UnidentifiedImageError

MAX_BYTES = 10 * 1024 * 1024  # 10 MB
MAX_SIDE = 1600  # pixels; enough detail to read a textbook graph
ALLOWED_FORMATS = {"JPEG", "PNG", "WEBP"}

# Refuse "image bombs": tiny files that unpack into huge images.
Image.MAX_IMAGE_PIXELS = 50_000_000


class ImageError(ValueError):
    """The upload is not an image we can use."""


def prepare_image(data: bytes) -> bytes:
    """Return a cleaned PNG: upright, at most MAX_SIDE pixels, better contrast.

    Saving as a new PNG also drops the photo's metadata (camera, place, time).
    """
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
    img.thumbnail((MAX_SIDE, MAX_SIDE))
    img = ImageOps.autocontrast(img, cutoff=1)

    out = io.BytesIO()
    img.save(out, format="PNG", optimize=True)
    return out.getvalue()
