"""Builds the three GIFs from the frames capture.mjs saved.

Usage:  python make.py <framesDir>
Writes sweep.gif, layers.gif and haul.gif next to this file. Each is 800 by 800 px: a heading, the app's
own drawing of Little Dry Creek in the middle, and a strip under it.
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image

frames_dir = Path(sys.argv[1])
here = Path(__file__).parent
MAP_AT = (0, 140)
MAP_SIZE = (800, 600)
CLEAR = 255   # the palette slot kept for "same as the frame before"


def card(title: str, frame: Path) -> Image.Image:
    """One finished picture: the still card with a frame of the app in its gap."""
    out = Image.open(frames_dir / "titles" / f"{title}.png").convert("RGB")
    out.paste(Image.open(frame).convert("RGB").resize(MAP_SIZE, Image.LANCZOS), MAP_AT)
    return out


def save_gif(name: str, pictures: list[Image.Image], durations: list[int]) -> None:
    """One palette for the whole clip and no dithering. Each frame after the first keeps only the pixels that
    changed and leaves the rest see-through, so the parts that hold still cost almost nothing."""
    step = max(1, len(pictures) // 8)
    sample = pictures[::step]
    strip = Image.new("RGB", (800 * len(sample), 800))
    for i, p in enumerate(sample):
        strip.paste(p, (800 * i, 0))
    palette = strip.quantize(colors=255, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
    full = [np.asarray(p.quantize(palette=palette, dither=Image.Dither.NONE)) for p in pictures]
    frames = []
    for i, now in enumerate(full):
        data = now if i == 0 else np.where(now == full[i - 1], CLEAR, now).astype(np.uint8)
        frame = Image.fromarray(data, "P")
        frame.putpalette(palette.getpalette())
        frames.append(frame)
    path = here / f"{name}.gif"
    frames[0].save(path, save_all=True, append_images=frames[1:], duration=durations, loop=0, optimize=False, disposal=1, transparency=CLEAR)
    print(f"{name}.gif: {len(frames)} frames, {sum(durations) / 1000:.1f} s, {path.stat().st_size / 1e6:.1f} MB")


# Sweep: hold on 2013, carry the line across, hold on 2021, carry it back.
files = sorted((frames_dir / "sweep").glob("*.png"))
pictures = [card("sweep", f) for f in files]
durations = [70] * len(pictures)
durations[0] = 1100
durations[40] = 1800
for i in range(41, len(pictures)):
    durations[i] = 60
save_gif("sweep", pictures, durations)

# Layers: five drawings of the same ground, each held, with a short fade between them.
files = sorted((frames_dir / "layers").glob("*.png"))
stills = [card(f"layers-{i}", f) for i, f in enumerate(files)]
pictures, durations = [], []
for i, still in enumerate(stills):
    pictures.append(still)
    durations.append(1500 if i < len(stills) - 1 else 2400)
    nxt = stills[(i + 1) % len(stills)]
    for k in (0.33, 0.66):
        pictures.append(Image.blend(still, nxt, k))
        durations.append(60)
save_gif("layers", pictures, durations)

# Haul: the dashes run along the arrows, 80 ms a frame, and the clip loops.
files = sorted((frames_dir / "haul").glob("*.png"))
pictures = [card("haul", f) for f in files]
save_gif("haul", pictures, [80] * len(pictures))
