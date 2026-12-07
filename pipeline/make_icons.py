"""Draws the app's icons as PNGs: the tab icon fallback and the home-screen icons.

The drawing is a cross section. A solid level line is design grade. A dashed line
at 45 degrees is existing ground crossing it. The blue wedge is cut (ground above
grade) and the orange wedge is fill (ground below grade).

app/public/favicon.svg is the same drawing by hand; keep the two in step.

Usage: python pipeline/make_icons.py
"""
import math
from pathlib import Path

from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parent.parent / "app" / "public" / "icons"
TILE, CUT, FILL, LINE = "#1c1f24", "#2166ac", "#e08214", "#e8ebe6"
SUPERSAMPLE = 8


def draw(size: int, inset: float, radius: float, scale: float, cross_y: float = 32) -> Image.Image:
    """One icon. inset and radius are fractions of the size; scale shrinks the drawing inside the tile.

    The drawing is laid out on a 64-unit square with the two lines crossing at (32, 34), as in favicon.svg.
    cross_y is where that crossing lands, in the same units.
    """
    n = size * SUPERSAMPLE
    im = Image.new("RGBA", (n, n), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    a = inset * n
    if radius > 0:
        d.rounded_rectangle([a, a, n - a - 1, n - a - 1], radius=radius * n, fill=TILE)
    else:
        d.rectangle([a, a, n - a - 1, n - a - 1], fill=TILE)
    k = (n - 2 * a) / 64

    def at(x: float, y: float) -> tuple[float, float]:
        return (a + (32 + (x - 32) * scale) * k, a + (cross_y + (y - 34) * scale) * k)

    def poly(points: list[tuple[float, float]], color: str) -> None:
        d.polygon([at(x, y) for x, y in points], fill=color)

    poly([(32, 34), (56, 10), (56, 34)], CUT)
    poly([(32, 34), (8, 58), (8, 34)], FILL)
    poly([(6, 32), (58, 32), (58, 36), (6, 36)], LINE)
    # The dashed line: 5.5 on, 4.5 off, starting 1.5 along, 3.5 wide.
    x0, y0, x1, y1 = 9, 57, 55, 11
    length = math.hypot(x1 - x0, y1 - y0)
    ux, uy = (x1 - x0) / length, (y1 - y0) / length
    nx, ny = -uy * 1.75, ux * 1.75
    t = 1.5
    while t < length:
        s, e = t, min(t + 5.5, length)
        poly([(x0 + ux * s + nx, y0 + uy * s + ny), (x0 + ux * e + nx, y0 + uy * e + ny),
              (x0 + ux * e - nx, y0 + uy * e - ny), (x0 + ux * s - nx, y0 + uy * s - ny)], LINE)
        t += 10
    return im.resize((size, size), Image.LANCZOS)


def main() -> None:
    icons = {
        # Tab icon fallback: the drawing fills the tile so it reads at 16 pixels.
        "favicon-32.png": draw(32, 0, 14 / 64, 1.0, cross_y=34),
        # Home screens: a rounded tile with a clear margin around the drawing.
        "icon-192.png": draw(192, 20 / 512, 112 / 512, 0.76),
        "icon-512.png": draw(512, 20 / 512, 112 / 512, 0.76),
        # Maskable: a full square, drawing inside the middle 80 percent, because the phone cuts its own shape.
        "icon-192-maskable.png": draw(192, 0, 0, 0.70),
        "icon-512-maskable.png": draw(512, 0, 0, 0.70),
        # iOS rounds the corners itself and paints transparency black, so this one is a full square too.
        "apple-touch-icon.png": draw(180, 0, 0, 0.76),
    }
    for name, image in icons.items():
        image.save(OUT / name, optimize=True)
        print(f"{name}: {image.size[0]} px, {(OUT / name).stat().st_size:,} bytes")


if __name__ == "__main__":
    main()
