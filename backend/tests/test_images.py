import io

import pytest
from PIL import Image, ImageDraw

from app.images import MAX_BYTES, MAX_SIDE, ImageError, _flatten, estimate_leans, prepare_image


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


def grid_page() -> Image.Image:
    """A flat page with a grid, like graph paper, and a rising graph line."""
    img = Image.new("RGB", (1200, 900), "white")
    draw = ImageDraw.Draw(img)
    for x in range(200, 1001, 80):
        draw.line([(x, 150), (x, 750)], fill="gray", width=3)
    for y in range(150, 751, 60):
        draw.line([(200, y), (1000, y)], fill="gray", width=3)
    draw.line([(200, 750), (600, 390), (760, 390), (1000, 210)], fill="black", width=5)
    return img


def as_png(img: Image.Image) -> bytes:
    out = io.BytesIO()
    img.save(out, format="PNG")
    return out.getvalue()


def at_an_angle(img: Image.Image) -> Image.Image:
    """The same page photographed from one side: its sides are no longer parallel."""
    w, h = img.size
    corners = (30, 0, 0, h, w, h - 40, w - 30, 60)  # top left, bottom left, bottom right, top right
    # Built separately from the app's own maths: solve the eight equations directly.
    rows = []
    flat = [(0, 0), (0, h), (w, h), (w, 0)]
    for (x, y), (u, v) in zip(zip(corners[::2], corners[1::2]), flat):
        rows.append([x, y, 1, 0, 0, 0, -u * x, -u * y, u])
        rows.append([0, 0, 0, x, y, 1, -v * x, -v * y, v])
    for i in range(8):
        pivot = max(range(i, 8), key=lambda r: abs(rows[r][i]))
        rows[i], rows[pivot] = rows[pivot], rows[i]
        rows[i] = [n / rows[i][i] for n in rows[i]]
        for r in range(8):
            if r != i:
                rows[r] = [a - rows[r][i] * b for a, b in zip(rows[r], rows[i])]
    return img.transform(img.size, Image.PERSPECTIVE, [r[8] for r in rows], Image.BICUBIC, fillcolor="white")


def test_photo_taken_at_an_angle_is_flattened():
    prepared = prepare_image(as_png(at_an_angle(grid_page())))
    assert prepared.flattened
    # Nothing that leans is left in the result.
    assert estimate_leans(Image.open(io.BytesIO(prepared.png)).convert("RGB")) is None


def test_flat_page_is_not_flattened():
    assert not prepare_image(as_png(grid_page())).flattened


def test_tilted_flat_page_is_only_turned():
    page = grid_page().rotate(-4, resample=Image.BICUBIC, expand=True, fillcolor="white")
    prepared = prepare_image(as_png(page))
    assert abs(prepared.rotated_by - 4) <= 0.3 and not prepared.flattened


def test_page_without_lines_is_not_flattened():
    assert estimate_leans(Image.new("RGB", (800, 600), "white")) is None


def test_flattening_does_not_cut_off_the_page():
    page = Image.new("RGB", (800, 600), "white")
    draw = ImageDraw.Draw(page)
    corners = [(0, 0), (780, 0), (780, 580), (0, 580)]
    for corner in corners:
        draw.rectangle([corner, (corner[0] + 19, corner[1] + 19)], fill="black")
    flat = _flatten(page, (3.0, -3.0, 4.0, -4.0)).convert("L")
    dark = flat.point(lambda value: 255 if value < 100 else 0)
    w, h = flat.size
    for box in [(0, 0, w // 2, h // 2), (w // 2, 0, w, h // 2), (w // 2, h // 2, w, h), (0, h // 2, w // 2, h)]:
        assert dark.crop(box).getbbox() is not None
