#!/usr/bin/python3
"""New Year's monitor banner (tag `new-year-banner`): the gold "HAPPY NEW
YEAR" letter banner from the photo Robb supplied
(artifacts/new-year/banner-source.png), cut out of its white background
with a soft difference key (exact edge transparency, white un-mixed). Written at its source resolution,
cropped to the banner: artifacts/retired/ny-banner/banner.png.
Placement lives in code/src/app/landing/ny-banner/ny-banner.ts.
Usage: /usr/bin/python3 artifacts/make-ny-banner.py
"""
import os
from PIL import Image, ImageDraw, ImageFilter
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'artifacts', 'new-year', 'banner-source.png')
OUT = os.path.join(ROOT, 'artifacts', 'retired', 'ny-banner', 'banner.png')

im = Image.open(SRC).convert('RGB')
a = np.asarray(im).astype(np.float32)
# A difference key against the pure-white background: a pixel C = alpha*F +
# (1 - alpha)*white, and the gold / black letters are far from white, so
# alpha = (255 - min channel) / (255 - DARK). Soft, exact edges, letter holes
# come out on their own, no erosion. The cream string (~231) keeps ~30%:
# boosted below so it reads as a string.
DARK = 175.0
alpha = np.clip((255 - a.min(2)) / (255 - DARK), 0, 1)
alpha[alpha < 0.06] = 0                                     # JPEG noise in the white
string = (alpha > 0.1) & (alpha < 0.45) & (a.max(2) - a.min(2) < 25)
letters = np.asarray(Image.fromarray(((alpha > 0.6) * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(7))) > 0
string &= ~letters                                          # only the bare string, never a letter's soft edge
alpha = np.where(string, np.minimum(1, alpha * 2.2), alpha)
al = np.maximum(alpha, 1e-3)[..., None]
rgb = np.clip((a - 255 * (1 - al)) / al, 0, 255)           # un-mix the white
rgb = np.where(string[..., None], np.array([214, 206, 190]), rgb)   # the string: its own cream, not un-mixed noise
# edge pixels take the letter's colour from just inside (the photo's JPEG
# halo left them pale: a light rim on dark backgrounds)
solid = ((alpha > 0.92) & ~string).astype(np.float32)
def blur(x, r):
    return np.asarray(Image.fromarray(np.clip(x, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r))).astype(np.float32)
den = blur(solid * 255, 2) / 255 + 1e-4
inner = np.dstack([blur(rgb[..., i] * solid, 2) / den for i in range(3)])
edge = ((alpha <= 0.92) & ~string & (den > 0.05))[..., None]
rgb = np.where(edge, inner, rgb)
# the letters fade gold -> black toward the bottom; on the dark monitor the
# black bottoms vanish and the letters look cut off. Carry the gold all the
# way down: below each letter's upper half, lift the colour toward the gold
# of its top, keeping the foil's texture (its local light / dark variation)
lr = (alpha > 0.5) & ~string
rows = np.nonzero(lr.any(1))[0]
ytop, ybot = rows.min(), rows.max()
gold = np.median(rgb[lr & (np.arange(rgb.shape[0])[:, None] < ytop + (ybot - ytop) * 0.35)], axis=0)
lum = rgb.mean(2, keepdims=True)
tex = lum / np.maximum(blur(lum[..., 0], 3)[..., None], 1)              # foil texture, ~1
yy = np.arange(rgb.shape[0])[:, None, None]
w = np.clip((yy - (ytop + (ybot - ytop) * 0.3)) / ((ybot - ytop) * 0.55), 0, 1)
shade = 1 - 0.18 * w                                                    # a little darker toward the bottom
target = gold[None, None, :] * np.clip(tex, 0.7, 1.3) * shade
rgb = np.where(lr[..., None], rgb * (1 - w) + target * w, rgb)
# pull the letters' soft edge in a touch: the outermost, palest ring goes
alpha = np.where(string, alpha, np.clip((alpha - 0.3) / 0.7, 0, 1))
# the string: the photo's is faint and broken up by the letters, so draw it
# as one smooth line along its own path (a quadratic fitted to the visible
# string pixels), BEHIND the letters
ys, xs = np.nonzero(string)
cf = np.polyfit(xs, ys, 2)
line = Image.new('L', (a.shape[1] * 3, a.shape[0] * 3), 0)
pts = [(x * 3, np.polyval(cf, x) * 3) for x in range(0, a.shape[1], 2)]
ImageDraw.Draw(line).line(pts, fill=230, width=5)
line = np.asarray(line.resize((a.shape[1], a.shape[0]), Image.LANCZOS)).astype(np.float32) / 255
letters_a = np.where(string, 0, alpha)
a_out = letters_a + line * (1 - letters_a)
cream = np.array([214, 206, 190], np.float32)
rgb = (rgb * letters_a[..., None] + cream * (line * (1 - letters_a))[..., None]) / np.maximum(a_out, 1e-3)[..., None]
out = Image.fromarray(np.dstack([rgb, a_out * 255]).clip(0, 255).astype(np.uint8))
bb = out.getbbox()
out = out.crop(bb)
os.makedirs(os.path.dirname(OUT), exist_ok=True)
out.save(OUT, optimize=True)
print('banner.png', out.size, 'from source box', bb)
