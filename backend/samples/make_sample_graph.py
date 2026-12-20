"""Draw a clean sample distance-time graph (bus A) as a PNG.

We use it to test extraction without a textbook photo. Its true values are
known, so we can check what the model reads:
(0, 0) (2, 1) (4, 2) (7, 2) (9, 3), time in minutes, distance in km.

Run from the backend folder:
    .venv\\Scripts\\python samples\\make_sample_graph.py
"""

from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

POINTS = [(0, 0), (2, 1), (4, 2), (7, 2), (9, 3)]
X_MAX, Y_MAX = 10, 4
W, H = 900, 640
LEFT, RIGHT, TOP, BOTTOM = 110, 40, 80, 100


def font(size: int) -> ImageFont.ImageFont:
    for name in ("arial.ttf", "DejaVuSans.ttf"):
        try:
            return ImageFont.truetype(name, size)
        except OSError:
            continue
    return ImageFont.load_default(size=size)


def draw(path: Path) -> None:
    img = Image.new("RGB", (W, H), "white")
    d = ImageDraw.Draw(img)

    def sx(x: float) -> float:
        return LEFT + x / X_MAX * (W - LEFT - RIGHT)

    def sy(y: float) -> float:
        return H - BOTTOM - y / Y_MAX * (H - TOP - BOTTOM)

    small, mid = font(22), font(26)
    for x in range(X_MAX + 1):
        d.line([(sx(x), TOP), (sx(x), H - BOTTOM)], fill="#dddddd", width=1)
        d.text((sx(x), H - BOTTOM + 12), str(x), fill="black", font=small, anchor="mt")
    for y in range(Y_MAX + 1):
        d.line([(LEFT, sy(y)), (W - RIGHT, sy(y))], fill="#dddddd", width=1)
        d.text((LEFT - 14, sy(y)), str(y), fill="black", font=small, anchor="rm")
    d.line([(LEFT, H - BOTTOM), (W - RIGHT, H - BOTTOM)], fill="black", width=3)
    d.line([(LEFT, TOP), (LEFT, H - BOTTOM)], fill="black", width=3)

    d.text((W / 2, 30), "Distance-time graph of a bus", fill="black", font=mid, anchor="mm")
    d.text(((LEFT + W - RIGHT) / 2, H - 35), "Time (minutes)", fill="black", font=mid, anchor="mm")
    label = Image.new("RGBA", (300, 40), (255, 255, 255, 0))
    ImageDraw.Draw(label).text((150, 20), "Distance (km)", fill="black", font=mid, anchor="mm")
    label = label.rotate(90, expand=True)
    img.paste(label, (20, int((TOP + H - BOTTOM) / 2 - 150)), label)

    d.line([(sx(x), sy(y)) for x, y in POINTS], fill="#1a5fb4", width=4)
    for x, y in POINTS:
        d.ellipse([sx(x) - 6, sy(y) - 6, sx(x) + 6, sy(y) + 6], fill="#1a5fb4")

    img.save(path)


if __name__ == "__main__":
    out = Path(__file__).resolve().parent / "bus-a.png"
    draw(out)
    print(f"Saved {out.name}")
