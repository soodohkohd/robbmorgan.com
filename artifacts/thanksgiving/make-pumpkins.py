#!/usr/bin/python3
"""Thanksgiving PUMPKIN on top of the book stack (tag `thanksgiving-pumpkins`):
the pumpkin photo Robb supplied (pumpkin-source.png: whole, upright,
side-on, on white, NO shadow under it), cut out off the white and
otherwise UNMODIFIED (no shading, no edge trim: Robb asked for the original).
Its shadow on the book is drawn OUTSIDE the image by landing/thanksgiving,
clipped to the top cover.

Alpha: everything not connected to the white backdrop, a soft 1 px edge,
and the white fringe un-mixed from the edge colours.

    /usr/bin/python3 artifacts/thanksgiving/make-pumpkins.py
"""
import os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = HERE.rsplit('/artifacts', 1)[0]

src = Image.open(f'{HERE}/pumpkin-source.png').convert('RGB')
src = src.resize((src.width * 2, src.height * 2), Image.LANCZOS)
a = np.asarray(src, np.float32)
off_white = (255 - a).max(-1)                  # how far from white
solid = Image.fromarray(((off_white > 40) * 255).astype(np.uint8)).filter(ImageFilter.MedianFilter(5))
fill = solid.copy()
for c in [(0, 0), (fill.width - 1, 0), (0, fill.height - 1), (fill.width - 1, fill.height - 1)]:
    ImageDraw.floodfill(fill, c, 128)
inside = (np.asarray(fill) != 128).astype(np.uint8) * 255
alpha = inside.astype(np.float32) / 255           # the whole pumpkin, nothing trimmed
alpha = np.asarray(Image.fromarray((alpha * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.7)), np.float32) / 255
al = np.maximum(alpha, 0.15)[..., None]
rgb = np.clip((a - 255 * (1 - al)) / al, 0, 255)                # un-mix the white fringe
rgb = np.where(alpha[..., None] > 0.97, a, rgb)

# The light outline: the photo's own edge pixels are blended with the white
# backdrop. The silhouette is NOT trimmed (no erosion, so nothing of the
# pumpkin is lost); instead the outer band's COLOUR is replaced by the
# pumpkin's colour from just inside it (a masked blur of the clean interior),
# and only where the edge pixel is lighter than that (darker edges are kept).
solid_in = (alpha > 0.99).astype(np.uint8) * 255
clean = np.asarray(Image.fromarray(solid_in).filter(ImageFilter.MinFilter(9)), np.float32) / 255   # 4 px (2x) in from the edge
band = (alpha > 0.01) & (clean < 0.5)
def mblur(x, r):
    return np.asarray(Image.fromarray(np.clip(x, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r)), np.float32)
w = mblur(clean * 255, 5) / 255
fillc = np.dstack([mblur(rgb[..., i] * clean, 5) for i in range(3)]) / np.maximum(w, 1e-3)[..., None]
# reach further than the blur for the outermost pixels
for r in (10, 16):
    w2 = mblur(clean * 255, r) / 255
    f2 = np.dstack([mblur(rgb[..., i] * clean, r) for i in range(3)]) / np.maximum(w2, 1e-3)[..., None]
    fillc = np.where((w < 0.05)[..., None], f2, fillc); w = np.maximum(w, w2)
lum = lambda c: c[..., 0] * 0.3 + c[..., 1] * 0.59 + c[..., 2] * 0.11
lighter = band & (lum(rgb) > lum(fillc))
rgb = np.where(lighter[..., None], fillc, rgb)

im = Image.fromarray(np.dstack([rgb, alpha * 255]).astype(np.uint8))
im = im.crop(im.getchannel('A').point(lambda v: 255 if v > 12 else 0).getbbox())
out = im.resize((im.width // 2, im.height // 2), Image.LANCZOS)
dst = f'{ROOT}/code/public/thanksgiving/pumpkin.webp'
out.save(dst, 'webp', quality=90, method=6)
print(dst, out.size, os.path.getsize(dst) // 1024, 'KB')
