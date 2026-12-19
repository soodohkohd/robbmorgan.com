#!/usr/bin/python3
"""Leaf sprites for the Thanksgiving LEAF GARLAND (tag `thanksgiving-garland`)
across the top of the window: two real autumn leaf photos, a maple and a red
oak (maple-leaf-source.png / oak-leaf-source.png, Pixabay, ThomasWolter,
Pixabay Content License; see SOURCES.md), already cut out on transparency,
cropped square, three colours each (6 sprites) so the garland isn't one leaf
repeated. 128 px (shown at ~34-60 scene px).
The stem points LEFT in the sprite (the garland rotates them to hang).

    /usr/bin/python3 artifacts/thanksgiving/make-leaf-garland.py
"""
import os
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = HERE.rsplit('/artifacts', 1)[0]
def square(path):
    src = Image.open(path).convert('RGBA')
    x0, y0, x1, y1 = src.getchannel('A').point(lambda v: 255 if v > 20 else 0).getbbox()
    side = max(x1 - x0, y1 - y0) + 6
    cx, cy = (x0 + x1) // 2, (y0 + y1) // 2
    sq = Image.new('RGBA', (side, side), (0, 0, 0, 0))
    sq.paste(src.crop((cx - side // 2, cy - side // 2, cx + side // 2, cy + side // 2)), (0, 0))
    return sq.resize((128, 128), Image.LANCZOS)


maple = square(f'{HERE}/maple-leaf-source.png')
oak = square(f'{HERE}/oak-leaf-source.png')     # a red oak leaf, same photographer / series


def shift(im, hue_deg, sat, val):
    hsv = np.asarray(im.convert('RGB').convert('HSV'), np.float32)
    hsv[..., 0] = (hsv[..., 0] + hue_deg / 360 * 255) % 255
    hsv[..., 1] = np.clip(hsv[..., 1] * sat, 0, 255)
    hsv[..., 2] = np.clip(hsv[..., 2] * val, 0, 255)
    out = Image.merge('HSV', [Image.fromarray(hsv[..., k].astype(np.uint8)) for k in range(3)]).convert('RGBA')
    out.putalpha(im.getchannel('A'))
    return out


os.makedirs(f'{ROOT}/code/public/thanksgiving', exist_ok=True)
VARIANTS = {
    'maple-gold': maple, 'maple-red': shift(maple, -14, 1.1, 0.9), 'maple-brown': shift(maple, -6, 0.62, 0.72),
    'oak-red': oak, 'oak-orange': shift(oak, 14, 1.05, 1.08), 'oak-brown': shift(oak, 8, 0.6, 0.7),
}
for name, im in VARIANTS.items():
    im.save(f'{ROOT}/code/public/thanksgiving/{name}.webp', 'webp', quality=88, method=6)
    print(name)
