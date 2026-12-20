"""Make samples/photo.jpg: a textbook-style graph that looks like a phone photo.

It is harder than bus-a.png: printed page, slight tilt, uneven light,
grain and JPEG blur. The true values are known, so we can check what the
model reads:

    Cyclist: time in seconds, distance in metres
    (0, 0) (10, 50) (20, 100) (30, 150) (40, 150) (50, 150) (60, 250)

This is a simulated photo. Real textbook photos are still the best test.

Run from the backend folder:
    .venv\\Scripts\\python samples\\make_sample_photo.py
"""

import random
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont

POINTS = [(0, 0), (10, 50), (20, 100), (30, 150), (40, 150), (50, 150), (60, 250)]
X_MAX, X_STEP = 70, 10
Y_MAX, Y_STEP = 300, 50
PAPER = (246, 241, 228)
INK = (35, 35, 40)


def font(size: int, bold: bool = False) -> ImageFont.ImageFont:
    names = ("timesbd.ttf", "georgiab.ttf") if bold else ("times.ttf", "georgia.ttf")
    for name in names + ("DejaVuSerif.ttf",):
        try:
            return ImageFont.truetype(name, size)
        except OSError:
            continue
    return ImageFont.load_default(size=size)


def draw_page() -> Image.Image:
    W, H = 1300, 1150
    page = Image.new("RGB", (W, H), PAPER)
    d = ImageDraw.Draw(page)
    body, small, cap = font(30), font(24), font(28, bold=True)

    # Some page text around the figure, as in a textbook.
    d.text((70, 50), "Activity: A cyclist rides along a straight road. A friend notes", fill=INK, font=body)
    d.text((70, 92), "the distance from the start every 10 seconds and plots the graph.", fill=INK, font=body)

    left, right, top, bottom = 190, 1210, 190, 880

    def sx(x: float) -> float:
        return left + x / X_MAX * (right - left)

    def sy(y: float) -> float:
        return bottom - y / Y_MAX * (bottom - top)

    for x in range(0, X_MAX + 1, X_STEP):
        d.line([(sx(x), top), (sx(x), bottom)], fill=(200, 196, 186), width=1)
        d.text((sx(x), bottom + 14), str(x), fill=INK, font=small, anchor="mt")
    for y in range(0, Y_MAX + 1, Y_STEP):
        d.line([(left, sy(y)), (right, sy(y))], fill=(200, 196, 186), width=1)
        d.text((left - 14, sy(y)), str(y), fill=INK, font=small, anchor="rm")
    d.line([(left, bottom), (right + 10, bottom)], fill=INK, width=3)
    d.line([(left, top - 10), (left, bottom)], fill=INK, width=3)

    d.text(((left + right) / 2, bottom + 62), "Time (s)", fill=INK, font=body, anchor="mm")
    label = Image.new("RGBA", (320, 44), (0, 0, 0, 0))
    ImageDraw.Draw(label).text((160, 22), "Distance (m)", fill=INK, font=body, anchor="mm")
    label = label.rotate(90, expand=True)
    page.paste(label, (60, int((top + bottom) / 2 - 160)), label)

    d.line([(sx(x), sy(y)) for x, y in POINTS], fill=INK, width=4)
    for x, y in POINTS:
        d.ellipse([sx(x) - 7, sy(y) - 7, sx(x) + 7, sy(y) + 7], fill=INK)

    d.text((W / 2, 1010), "Fig. 3  Distance-time graph of a cyclist", fill=INK, font=cap, anchor="mm")
    d.text((70, 1070), "Study the graph carefully and answer the questions that follow.", fill=INK, font=body)
    return page


def make_photo_like(page: Image.Image) -> Image.Image:
    random.seed(7)  # the same photo every time

    # The page lies on a table, slightly turned.
    table = Image.new("RGB", (1500, 1350), (92, 74, 58))
    turned = page.rotate(-2.5, resample=Image.BICUBIC, expand=True, fillcolor=(92, 74, 58))
    table.paste(turned, (60, 60))

    # Uneven light: brighter at the top left, darker at the bottom right.
    light = Image.linear_gradient("L").rotate(-35, expand=False).resize(table.size)
    light = light.point(lambda v: 255 - int(v * 0.30))
    table = ImageChops.multiply(table, Image.merge("RGB", (light, light, light)))

    # Camera grain and a little blur.
    grain = Image.effect_noise(table.size, 18).convert("RGB")
    table = Image.blend(table, ImageChops.multiply(table, grain.point(lambda v: 200 + v // 5)), 0.35)
    table = table.filter(ImageFilter.GaussianBlur(0.8))

    return table.resize((1200, 1080), Image.LANCZOS)


if __name__ == "__main__":
    out = Path(__file__).resolve().parent / "photo.jpg"
    make_photo_like(draw_page()).save(out, format="JPEG", quality=80)
    print(f"Saved {out.name}")
