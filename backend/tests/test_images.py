import io

import pytest
from PIL import Image, ImageDraw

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
    png = prepare_image(jpeg_bytes()).png
    assert Image.open(io.BytesIO(png)).format == "PNG"


def test_large_photo_is_shrunk():
    png = prepare_image(jpeg_bytes(size=(4000, 3000))).png
    assert max(Image.open(io.BytesIO(png)).size) == MAX_SIDE


def test_photo_metadata_is_removed():
    png = prepare_image(jpeg_bytes(exif=True)).png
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


def lined_page(tilt: float) -> bytes:
    """A white page with dark horizontal lines (like grid lines), turned by `tilt` degrees."""
    img = Image.new("RGB", (1000, 800), "white")
    draw = ImageDraw.Draw(img)
    for y in range(100, 750, 60):
        draw.line([(80, y), (920, y)], fill="black", width=3)
    img = img.rotate(-tilt, resample=Image.BICUBIC, expand=True, fillcolor="white")
    out = io.BytesIO()
    img.save(out, format="PNG")
    return out.getvalue()


@pytest.mark.parametrize("tilt", [3.0, -4.5, 7.0])
def test_tilted_photo_is_straightened(tilt):
    rotated_by = prepare_image(lined_page(tilt)).rotated_by
    assert abs(rotated_by - tilt) <= 0.3


def test_straight_photo_is_not_turned():
    assert prepare_image(lined_page(0)).rotated_by == 0.0
