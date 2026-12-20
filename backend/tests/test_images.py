import io

import pytest
from PIL import Image

from app.images import MAX_BYTES, MAX_SIDE, ImageError, prepare_image


def jpeg_bytes(size=(800, 600), exif: bool = False) -> bytes:
    img = Image.new("RGB", size, "white")
    out = io.BytesIO()
    if exif:
        info = Image.Exif()
        info[0x010F] = "PhoneMaker"  # camera make
        img.save(out, format="JPEG", exif=info)
    else:
        img.save(out, format="JPEG")
    return out.getvalue()


def test_returns_png():
    png = prepare_image(jpeg_bytes())
    assert Image.open(io.BytesIO(png)).format == "PNG"


def test_large_photo_is_shrunk():
    png = prepare_image(jpeg_bytes(size=(4000, 3000)))
    assert max(Image.open(io.BytesIO(png)).size) == MAX_SIDE


def test_photo_metadata_is_removed():
    png = prepare_image(jpeg_bytes(exif=True))
    assert len(Image.open(io.BytesIO(png)).getexif()) == 0


def test_text_file_is_refused():
    with pytest.raises(ImageError, match="not a readable image"):
        prepare_image(b"this is not an image")


def test_empty_file_is_refused():
    with pytest.raises(ImageError, match="empty"):
        prepare_image(b"")


def test_too_large_file_is_refused():
    with pytest.raises(ImageError, match="10 MB"):
        prepare_image(b"0" * (MAX_BYTES + 1))


def test_unsupported_format_is_refused():
    out = io.BytesIO()
    Image.new("RGB", (50, 50)).save(out, format="BMP")
    with pytest.raises(ImageError, match="JPEG, PNG or WEBP"):
        prepare_image(out.getvalue())
