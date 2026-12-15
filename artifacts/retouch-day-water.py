#!/usr/bin/env python3
"""Wash out static swell lines in the DAY desk scenes (morning/afternoon/evening).

The AI-generated backgrounds baked a few frozen swell / wave lines out in the
open water past the animated surf. Next to the moving surf they read as static
waves. This retouch blends the water inside hand-drawn REGIONS toward a
smoothed (median + gaussian) version of itself, so those lines dissolve into
the surrounding sea, with a feathered edge so there's no visible seam:
  - the black window frame (right of FRAME_X) is excluded from the smoothing
    so it can't bleed into the water;
  - the regions stay out in the water (the animated surf is untouched).
Same approach as retouch-night-water.py, which calms the night scene.

Run from the repo root:
  python3 artifacts/retouch-day-water.py            # previews to /tmp only
  python3 artifacts/retouch-day-water.py --apply    # writes the PNGs + WebPs

--apply updates artifacts/background-<t>.png (source) and
code/public/desk-scene-<t>.webp (served, quality 85) for each day scene. It
works on the CURRENT source, so re-running applies it again (it's mild, but
don't run --apply twice). After --apply, REGENERATE the waves so the wave
overlay samples the retouched base:
  python3 artifacts/make-beach-wave.py
"""
import sys
from PIL import Image, ImageDraw, ImageFilter
import numpy as np

SCENES = ('morning', 'afternoon', 'evening')

# Regions to wash out, scene-% polygons (traced from Robb's markup over the
# afternoon scene; all three day scenes share the same composition).
REGIONS = [
    # small oval, top right, near the horizon
    [(29.44, 26.04), (29.52, 25.61), (29.76, 25.43), (30.00, 25.26), (30.26, 25.12),
     (30.52, 25.08), (30.76, 25.26), (30.88, 25.61), (30.96, 25.93), (30.96, 26.35),
     (30.82, 26.71), (30.42, 26.82), (30.04, 26.67), (29.58, 26.32)],
    # middle band
    [(27.58, 27.45), (27.80, 26.96), (28.24, 26.64), (28.96, 26.50), (29.52, 26.71),
     (29.98, 27.06), (30.38, 27.45), (30.62, 28.06), (30.06, 28.02), (29.60, 27.84),
     (29.22, 27.74), (28.62, 27.74), (28.00, 27.70), (27.62, 27.52)],
    # lower band (the outer wave line)
    [(27.20, 27.85), (27.70, 27.85), (28.60, 28.10), (29.20, 28.59), (29.80, 29.05), (30.36, 29.58),
     (30.84, 30.11), (31.02, 31.17), (30.64, 31.60), (30.28, 31.56), (29.82, 31.39),
     (29.40, 31.17), (28.98, 30.89), (28.58, 30.46), (28.24, 30.00), (27.72, 29.44),
     (27.39, 28.83)],
]
FRAME_X = 30.97   # scene-%: the black window frame starts here
MEDIAN = 21       # median window (odd) — removes the swell bands (wide ones too)
BLUR = 3.0        # extra gaussian on the median, for a natural soft sea
STRENGTH = 0.95   # blend toward the smoothed water inside the regions
FEATHER = 6       # region edge feather (scene px)


def retouch(im):
    W, H = im.size
    arr = np.asarray(im).astype(np.float32)
    fx = int(FRAME_X / 100 * W)

    # Smoothed water, computed on a copy where the frame is replaced by the
    # water column just left of it, so the black frame can't bleed in.
    src = arr.copy()
    src[:, fx:] = src[:, fx - 1:fx]
    sm = Image.fromarray(src.astype('uint8')).filter(ImageFilter.MedianFilter(MEDIAN))
    sm = np.asarray(sm.filter(ImageFilter.GaussianBlur(BLUR))).astype(np.float32)

    m = Image.new('L', (W, H), 0)
    d = ImageDraw.Draw(m)
    for poly in REGIONS:
        d.polygon([(x / 100 * W, y / 100 * H) for x, y in poly], fill=255)
    m = m.filter(ImageFilter.GaussianBlur(FEATHER))
    M = np.asarray(m).astype(np.float32) / 255
    M[:, fx:] = 0                                     # never touch the frame

    a = (M * STRENGTH)[:, :, None]
    out = arr * (1 - a) + sm * a
    return Image.fromarray(np.clip(out, 0, 255).astype('uint8'))


def main():
    apply = '--apply' in sys.argv
    for t in SCENES:
        srcp = f'artifacts/background-{t}.png'
        webp = f'code/public/desk-scene-{t}.webp'
        im = Image.open(srcp).convert('RGB')
        out = retouch(im)
        if apply:
            out.save(srcp)
            out.save(webp, 'webp', quality=85, method=6)
            print('wrote', srcp, 'and', webp)
        else:
            out.save(f'/tmp/{t}-retouched.png')
            print('preview ->', f'/tmp/{t}-retouched.png')
    if apply:
        print('NOW REGENERATE THE WAVES: python3 artifacts/make-beach-wave.py')


if __name__ == '__main__':
    main()
