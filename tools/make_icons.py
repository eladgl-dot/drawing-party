# Draws the app icons into app/icons/. Run: python -I tools/make_icons.py
from pathlib import Path
from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parent.parent / "app" / "icons"
OUT.mkdir(exist_ok=True)
S = 1024  # draw big, then shrink for smooth edges


def gradient(size):
    a, b = (123, 92, 255), (255, 90, 95)
    img = Image.new("RGB", (size, size))
    px = img.load()
    for y in range(size):
        for x in range(size):
            t = (x + y) / (2 * size - 2)
            px[x, y] = tuple(round(a[i] + (b[i] - a[i]) * t) for i in range(3))
    return img


def art(scale):
    """Palette + brush, centred, filling `scale` of the canvas (transparent background)."""
    im = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    c, r = S / 2, S * scale / 2

    def box(cx, cy, rad):
        return [c + (cx * r) - rad * r, c + (cy * r) - rad * r, c + (cx * r) + rad * r, c + (cy * r) + rad * r]

    d.ellipse([c - r * 0.95, c - r * 0.78, c + r * 0.95, c + r * 0.86], fill=(255, 255, 255, 255))  # palette
    d.ellipse(box(0.42, 0.38, 0.17), fill=(0, 0, 0, 0))                                               # thumb hole
    for (x, y, col) in [(-0.5, -0.2, (255, 90, 95)), (-0.12, -0.48, (255, 210, 63)),
                        (0.32, -0.36, (34, 181, 115)), (-0.52, 0.28, (45, 156, 255))]:
        d.ellipse(box(x, y, 0.16), fill=col + (255,))
    # brush: handle + tip, across the palette
    d.line([c + r * 0.05, c + r * 0.62, c + r * 0.78, c - r * 0.9], fill=(31, 33, 64, 255), width=int(r * 0.13))
    d.ellipse(box(0.02, 0.66, 0.11), fill=(123, 92, 255, 255))
    return im


def make(size, name, scale, rounded):
    bg = gradient(S).convert("RGBA")
    bg.alpha_composite(art(scale))
    if rounded:
        mask = Image.new("L", (S, S), 0)
        ImageDraw.Draw(mask).rounded_rectangle([0, 0, S - 1, S - 1], radius=S * 0.22, fill=255)
        bg.putalpha(mask)
    bg.resize((size, size), Image.LANCZOS).save(OUT / name)


make(192, "icon-192.png", 0.78, True)
make(512, "icon-512.png", 0.78, True)
make(512, "icon-maskable-512.png", 0.6, False)   # Android crops to a circle: keep the art in the middle 60%
make(180, "apple-touch-icon.png", 0.7, False)
print("icons written to", OUT)
