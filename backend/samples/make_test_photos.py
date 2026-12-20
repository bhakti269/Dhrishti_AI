"""Make 5 simulated phone photos of textbook graphs, each with a different problem.

They go into backend\\my-photos together with answers.json (the true values),
so scripts\\try_folder.py can score what Gemini reads. These are made by code,
not real photos: real textbook photos are still the best test.

    1-straight.jpg    speed-time graph, photographed straight on
    2-tilted.jpg      tilted 6 degrees, with a shadow
    3-angle.jpg       taken at an angle: the page looks like a trapezium
    4-spine.jpg       page curves near the book's spine
    5-dim-half.jpg    dim, blurry photo; some true values lie halfway between grid lines

Run from the backend folder:
    .venv\\Scripts\\python samples\\make_test_photos.py
"""

import json
import random
from dataclasses import dataclass
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageEnhance, ImageFilter, ImageFont

OUT = Path(__file__).resolve().parent.parent / "my-photos"
PAPER = (246, 241, 228)
INK = (35, 35, 40)
TABLE = (92, 74, 58)


@dataclass
class Graph:
    intro: str
    caption: str
    x_label: str
    y_label: str
    x_max: float
    x_step: float
    y_max: float
    y_step: float
    points: list[tuple[float, float]]


GRAPHS = {
    "1-straight.jpg": Graph(
        "A car starts from rest, drives at a steady speed and then stops.",
        "Fig. 8.4 Speed-time graph of a car",
        "Time (s)", "Speed (m/s)", 25, 5, 15, 2.5,
        [(0, 0), (5, 10), (15, 10), (20, 0)],
    ),
    "2-tilted.jpg": Graph(
        "A bus travels between two towns and stops at a station on the way.",
        "Fig. 2 Distance-time graph of a bus journey",
        "Time (h)", "Distance (km)", 8, 1, 140, 20,
        [(0, 0), (2, 60), (3, 60), (5, 120), (6, 120)],
    ),
    "3-angle.jpg": Graph(
        "Ravi walks to the market, waits there, and walks back home.",
        "Fig. 5 Ravi's distance from home",
        "Time (min)", "Distance from home (m)", 50, 10, 500, 100,
        [(0, 0), (10, 400), (30, 400), (40, 0)],
    ),
    "4-spine.jpg": Graph(
        "A train speeds up, travels at a steady speed and then slows down.",
        "Fig. 11 Distance-time graph of a train",
        "Time (min)", "Distance (km)", 12, 2, 12, 2,
        [(0, 0), (2, 1), (4, 4), (8, 10), (10, 11)],
    ),
    "5-dim-half.jpg": Graph(
        "A girl cycles to school. Her friend records the distance every 2 minutes.",
        "Fig. 6 Distance-time graph of a cyclist",
        "Time (min)", "Distance (km)", 10, 2, 5, 1,
        [(0, 0), (2, 1.5), (4, 3), (6, 3), (8, 4.5)],
    ),
}


def font(size: int, bold: bool = False) -> ImageFont.ImageFont:
    names = ("timesbd.ttf", "georgiab.ttf") if bold else ("times.ttf", "georgia.ttf")
    for name in names + ("DejaVuSerif.ttf",):
        try:
            return ImageFont.truetype(name, size)
        except OSError:
            continue
    return ImageFont.load_default(size=size)


def tick(v: float) -> str:
    return f"{v:g}"


def draw_page(g: Graph, grid: tuple[int, int, int] = (200, 196, 186)) -> Image.Image:
    W, H = 1300, 1150
    page = Image.new("RGB", (W, H), PAPER)
    d = ImageDraw.Draw(page)
    body, small, cap = font(30), font(24), font(28, bold=True)
    d.text((70, 60), g.intro, fill=INK, font=body)

    left, right, top, bottom = 200, 1210, 170, 880

    def sx(x):
        return left + x / g.x_max * (right - left)

    def sy(y):
        return bottom - y / g.y_max * (bottom - top)

    n_x, n_y = round(g.x_max / g.x_step), round(g.y_max / g.y_step)
    for i in range(n_x + 1):
        x = i * g.x_step
        d.line([(sx(x), top), (sx(x), bottom)], fill=grid, width=1)
        d.text((sx(x), bottom + 14), tick(x), fill=INK, font=small, anchor="mt")
    for i in range(n_y + 1):
        y = i * g.y_step
        d.line([(left, sy(y)), (right, sy(y))], fill=grid, width=1)
        d.text((left - 14, sy(y)), tick(y), fill=INK, font=small, anchor="rm")
    d.line([(left, bottom), (right + 10, bottom)], fill=INK, width=3)
    d.line([(left, top - 10), (left, bottom)], fill=INK, width=3)

    d.text(((left + right) / 2, bottom + 62), g.x_label, fill=INK, font=body, anchor="mm")
    label = Image.new("RGBA", (420, 44), (0, 0, 0, 0))
    ImageDraw.Draw(label).text((210, 22), g.y_label, fill=INK, font=body, anchor="mm")
    label = label.rotate(90, expand=True)
    page.paste(label, (55, int((top + bottom) / 2 - 210)), label)

    d.line([(sx(x), sy(y)) for x, y in g.points], fill=INK, width=4)
    for x, y in g.points:
        d.ellipse([sx(x) - 7, sy(y) - 7, sx(x) + 7, sy(y) + 7], fill=INK)
    d.text((W / 2, 1010), g.caption, fill=INK, font=cap, anchor="mm")
    d.text((70, 1070), "Study the graph carefully and answer the questions that follow.", fill=INK, font=body)
    return page


def on_table(page: Image.Image, size=(1500, 1350), at=(100, 100)) -> Image.Image:
    table = Image.new("RGB", size, TABLE)
    table.paste(page, at)
    return table


def camera(img: Image.Image, light: float = 0.25, grain: int = 18, blur: float = 0.8) -> Image.Image:
    """Uneven light, grain and a little blur, like a phone camera."""
    gradient = Image.linear_gradient("L").rotate(-35).resize(img.size)
    gradient = gradient.point(lambda v: 255 - int(v * light))
    img = ImageChops.multiply(img, Image.merge("RGB", (gradient,) * 3))
    noise = Image.effect_noise(img.size, grain).convert("RGB")
    img = Image.blend(img, ImageChops.multiply(img, noise.point(lambda v: 200 + v // 5)), 0.35)
    return img.filter(ImageFilter.GaussianBlur(blur))


def tilted(page: Image.Image, angle: float) -> Image.Image:
    turned = page.rotate(angle, resample=Image.BICUBIC, expand=True, fillcolor=TABLE)
    img = on_table(turned, size=(1550, 1450), at=(60, 50))
    # A soft shadow across the lower right, like a hand or phone.
    shadow = Image.new("L", img.size, 255)
    ImageDraw.Draw(shadow).ellipse([900, 800, 2200, 2100], fill=150)
    shadow = shadow.filter(ImageFilter.GaussianBlur(90))
    return ImageChops.multiply(img, Image.merge("RGB", (shadow,) * 3))


def _solve(a: list[list[float]], b: list[float]) -> list[float]:
    """Solve a small linear system (Gaussian elimination)."""
    n = len(b)
    m = [row[:] + [b[i]] for i, row in enumerate(a)]
    for c in range(n):
        p = max(range(c, n), key=lambda r: abs(m[r][c]))
        m[c], m[p] = m[p], m[c]
        for r in range(n):
            if r != c:
                f = m[r][c] / m[c][c]
                m[r] = [x - f * y for x, y in zip(m[r], m[c])]
    return [m[i][n] / m[i][i] for i in range(n)]


def at_angle(page: Image.Image) -> Image.Image:
    """The phone was held at an angle: the far edge of the page looks narrower."""
    W, H = page.size
    size = (1500, 1350)
    # Where each page corner lands in the photo: top edge narrower than bottom.
    dst = [(330, 120), (1170, 150), (1400, 1250), (100, 1230)]
    src = [(0, 0), (W, 0), (W, H), (0, H)]
    a, b = [], []
    for (x, y), (u, v) in zip(dst, src):  # map photo point (x, y) -> page point (u, v)
        a.append([x, y, 1, 0, 0, 0, -u * x, -u * y]); b.append(u)
        a.append([0, 0, 0, x, y, 1, -v * x, -v * y]); b.append(v)
    coeffs = _solve(a, b)
    warped = page.transform(size, Image.PERSPECTIVE, coeffs, Image.BICUBIC, fillcolor=TABLE)
    return warped


def near_spine(page: Image.Image) -> Image.Image:
    """The page bends down into the book's spine on the left."""
    img = on_table(page)
    W, H = img.size
    out = Image.new("RGB", (W, H), TABLE)
    spine = 520  # the curve reaches this far into the photo
    for x in range(0, W, 2):
        strip = img.crop((x, 0, x + 2, H))
        dy = int(70 * (1 - x / spine) ** 2) if x < spine else 0
        out.paste(strip, (x, dy))
    # The paper near the spine is darker.
    shade = Image.linear_gradient("L").rotate(90).resize((spine, H)).point(lambda v: 130 + int(v * 0.49))
    mask = Image.new("L", (W, H), 255)
    mask.paste(shade, (0, 0))
    return ImageChops.multiply(out, Image.merge("RGB", (mask,) * 3))


def make_all() -> dict:
    random.seed(11)
    OUT.mkdir(exist_ok=True)
    photos = {
        "1-straight.jpg": camera(on_table(draw_page(GRAPHS["1-straight.jpg"])), light=0.15),
        "2-tilted.jpg": camera(tilted(draw_page(GRAPHS["2-tilted.jpg"]), -6)),
        "3-angle.jpg": camera(at_angle(draw_page(GRAPHS["3-angle.jpg"]))),
        "4-spine.jpg": camera(near_spine(draw_page(GRAPHS["4-spine.jpg"]))),
        "5-dim-half.jpg": camera(
            ImageEnhance.Brightness(on_table(draw_page(GRAPHS["5-dim-half.jpg"], grid=(222, 218, 208)))).enhance(0.6),
            light=0.3, grain=30, blur=1.6,
        ),
    }
    answers = {}
    for name, img in photos.items():
        img.convert("RGB").resize((1200, int(1200 * img.height / img.width)), Image.LANCZOS).save(
            OUT / name, format="JPEG", quality=78
        )
        answers[name] = [list(p) for p in GRAPHS[name].points]
    (OUT / "answers.json").write_text(json.dumps(answers, indent=2), encoding="utf-8")
    return answers


if __name__ == "__main__":
    for name in make_all():
        print(f"Saved {name}")
    print("Saved answers.json")
