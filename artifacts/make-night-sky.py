#!/usr/bin/python3
"""Masks for the landing's night sky effects (<app-night-sky>), from the night
scene, written to code/public/night/:

  sky-mask.png   full scene size; opaque only on CLEAR night sky (dark blue,
                 above the horizon). Clouds, the moon, palms, window frames,
                 the monitor and the curtain are clear, so a shooting star
                 passes BEHIND all of them.
  moon-path.png  just the moonlit path on the ocean (its bright pixels, soft
                 alpha by brightness), cropped to MOON_BOX. The page shimmers
                 a copy of it over the original.

Usage: /usr/bin/python3 artifacts/make-night-sky.py   (rerun if the night scene changes)
"""
import os
from PIL import Image, ImageFilter
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'code', 'public', 'night')
MOON_BOX = (1440, 188, 1670, 420)      # x0, y0, x1, y1 (scene px)

def main():
    os.makedirs(OUT, exist_ok=True)
    im = Image.open(os.path.join(ROOT, 'code', 'public', 'desk-scene-night.webp')).convert('RGB')
    a = np.asarray(im).astype(np.float32)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    lum = 0.299 * r + 0.587 * g + 0.114 * b
    H, W = lum.shape
    yy, xx = np.mgrid[0:H, 0:W]
    # horizon: ~190 px on the right (open ocean), ~175 over the left hills
    horizon = np.where(xx > 1080, 188, np.where(xx > 520, 120, 165))
    sky = (yy < horizon) & (lum > 13) & (lum < 46) & (b > r + 8)
    m = Image.fromarray((sky * 255).astype(np.uint8))
    m = m.filter(ImageFilter.MinFilter(5)).filter(ImageFilter.GaussianBlur(1.5))   # stay off edges
    out = Image.new('RGBA', (W, H), (255, 255, 255, 0)); out.putalpha(m)
    out.save(os.path.join(OUT, 'sky-mask.png'), optimize=True)

    x0, y0, x1, y1 = MOON_BOX
    c = a[y0:y1, x0:x1]
    cl = lum[y0:y1, x0:x1]
    al = np.clip((cl - 70) / 90, 0, 1)                     # only the moonlit glitter
    al[cl > 0] *= 1
    rgba = np.dstack([c, al * 255]).clip(0, 255).astype(np.uint8)
    Image.fromarray(rgba).save(os.path.join(OUT, 'moon-path.png'), optimize=True)
    for f in ('sky-mask.png', 'moon-path.png'):
        print(f, os.path.getsize(os.path.join(OUT, f)), 'bytes')

if __name__ == '__main__':
    main()
