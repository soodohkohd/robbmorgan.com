#!/usr/bin/python3
"""Halloween spider webs + spider (tag `halloween-web`), from Pixabay photos
(free licence, no attribution), sources in artifacts/halloween/:

  web-dew-source.jpg   #216714 a dew-covered orb web on dark, textured
                       ground: the silk is lifted out with a high-pass
                       (local brightness above its surroundings)
  spider-source.jpg    #4473803 a garden spider (Araneus) on pure black:
                       brightness key, legs and body kept

Outputs code/public/halloween/web-1.png, spider.png: pale silk
(and the spider) on transparent.
Usage: /usr/bin/python3 artifacts/make-halloween-web.py
"""
import os
from PIL import Image, ImageFilter
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'artifacts', 'halloween')
OUT = os.path.join(ROOT, 'code', 'public', 'halloween')


def lum(path, box=None):
    im = Image.open(os.path.join(SRC, path)).convert('L')
    if box: im = im.crop(box)
    return np.asarray(im).astype(np.float32)


def silk(alpha, tint=(236, 238, 242)):
    out = np.zeros(alpha.shape + (4,), np.uint8)
    out[..., :3] = tint
    out[..., 3] = (alpha.clip(0, 1) * 255).astype(np.uint8)
    return Image.fromarray(out)


os.makedirs(OUT, exist_ok=True)
# 1. the dewy web: high-pass against its blurred ground
L = lum('web-dew-source.jpg')
bg = np.asarray(Image.fromarray(L.astype(np.uint8)).filter(ImageFilter.GaussianBlur(14))).astype(np.float32)
a = np.clip((L - bg - 6) / 30, 0, 1)
a *= np.clip((L - 50) / 30, 0, 1)                       # only genuinely bright silk / dew
a = a ** 0.7                                            # stronger silk: it has to read on a bright sky
# no straight edges where the photo was cropped: fade the outer rings out
# softly around the hub, then add long anchor threads down to the bottom of
# the window (a real orb web is guyed to whatever is below it)
H0, W0 = a.shape
HUB = (635, 372)
yy, xx = np.mgrid[0:H0, 0:W0]
r = np.sqrt(((xx - HUB[0]) / (W0 * 0.5)) ** 2 + ((yy - HUB[1]) / (H0 * 0.47)) ** 2)
a = a * np.clip((1.0 - r) / 0.32, 0, 1) ** 0.8
EXT = 2130                                           # canvas height: down to the window's bottom (~430 scene px at 0.2)
canvas = np.zeros((EXT, W0), np.float32)
canvas[:H0] = a
from PIL import ImageDraw
th = Image.new('L', (W0 * 2, EXT * 2), 0); d = ImageDraw.Draw(th)
for (sx, sy, ex, ey, w) in [(560, 620, 470, EXT - 2, 3), (690, 640, 760, EXT - 2, 3), (380, 560, 120, EXT - 2, 2), (900, 560, 1200, EXT * 0.8, 2), (300, 470, 0, 900, 2)]:
    d.line([(sx * 2, sy * 2), (ex * 2, ey * 2)], fill=255, width=w)
th = np.asarray(th.resize((W0, EXT), Image.LANCZOS).filter(ImageFilter.GaussianBlur(0.6))).astype(np.float32) / 255
fade = np.clip(1 - (np.arange(EXT)[:, None] - H0 * 0.6) / (EXT * 1.1), 0.25, 1)    # threads thin out with length
canvas = np.maximum(canvas, th * 0.55 * fade)
w1 = silk(canvas)
w1.save(os.path.join(OUT, 'web-1.png'), optimize=True)
print('web-1.png', w1.size, '(no crop: hub stays at', HUB, ')')
# 3. the spider on pure black: alpha from the brightest channel
im = Image.open(os.path.join(SRC, 'spider-source.jpg')).convert('RGB')
c = np.asarray(im).astype(np.float32)
a = np.clip((c.max(2) - 14) / 50, 0, 1)
a = np.asarray(Image.fromarray((a * 255).astype(np.uint8)).filter(ImageFilter.MedianFilter(3))).astype(np.float32) / 255
rgb = c / np.maximum(a, 0.25)[..., None]                # un-mix the black from soft edges
sp = Image.fromarray(np.dstack([rgb.clip(0, 255), a * 255]).astype(np.uint8))
sp = sp.crop(sp.getbbox())
sp.save(os.path.join(OUT, 'spider.png'), optimize=True)
print('spider.png', sp.size)
