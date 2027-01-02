#!/usr/bin/python3
"""The darker band along the skyline of the EVENING and NIGHT scenes, taken out of the served pictures.

The drifting sky's mask for evening and night (sky/mask-evening.png, both use it) stops ~15 px above the sea horizon
and the ridge. In that strip the picture's own low sky showed under the painted, cloudless one drawn above it: at
sunset a deeper orange band along the whole skyline, at night a darker one (Robb, Dec 22 2026).

Robb's rule for the fix: do NOT add mask (no extra layer drawn over that strip); take the band out of the BACKGROUND.
So this script lays the page's empty sky (sky/base-<t>.png) into that strip of the served copies themselves,
code/public/desk-scene-<t>.webp and palm-plate-<t>.webp for evening and night, IN PLACE. The strip is found, not
stored: the skyline is the same in every scene and mid-day's low mask (sky/mask-afternoon-low.png) already follows
it, so the strip is where that mask is on and the evening mask is not, from row 120 down. Only sky pixels change:
whatever is much darker than the sky (a trunk, the post, the monitor, a hill) and the fronds (by their matte) are
kept; the palm plate has no trunks, so its strip is painted whole.

In place, not by rebuilding the copies with make-scene-clouds.py --cloudless: that was tried first and does NOT
reproduce the copies being served (thousands of pixels differ far from the strip). If the copies are ever rebuilt
from the originals, run this again afterwards (then make-calm-shore.py). Painting twice changes nothing more, but
each run re-encodes the four files: run it once.

usage: make-low-sky-evening.py --paint
"""
import os, sys
import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SKY = os.path.join(ROOT, 'code', 'public', 'sky'); WORK = os.path.join(ROOT, 'artifacts', 'working')
m = np.asarray(Image.open(os.path.join(WORK, 'sky', 'mask-evening.png')).convert('L')).astype(np.float64)
low = np.asarray(Image.open(os.path.join(WORK, 'sky', 'mask-afternoon-low.png')).convert('L')).astype(np.float64)
out = m.copy()
out[120:] = np.maximum(m[120:], low[120:])
print('strip rows:', int((out > m + 1).any(1).sum()))

if '--paint' in sys.argv:
    PUB = os.path.join(ROOT, 'code', 'public')
    extra_m = np.clip(out - m, 0, 255) / 255.0                                    # the added strip
    for t in ('evening', 'night'):
        base = np.asarray(Image.open(os.path.join(SKY, f'base-{t}.png')).convert('RGB').resize((1670, 200), Image.BICUBIC)).astype(float)
        p = os.path.join(PUB, f'desk-scene-{t}.webp')
        scene = np.asarray(Image.open(p).convert('RGB')).astype(float)
        lum = scene[:200] @ np.array([0.3, 0.59, 0.11])
        S0 = np.median(lum[m > 230])                                              # this scene's own sky brightness
        sky = np.clip((lum - 0.35 * S0) / (0.25 * S0), 0, 1) if t != 'night' else np.clip((lum - 22) / 8, 0, 1)
        F = np.asarray(Image.open(os.path.join(WORK, 'sky-plane', f'fronds-{t}.png')).convert('RGBA'))[:200, :, 3].astype(float) / 255
        F[:, :1020] = 0; F[:, 1480:] = 0                                          # (the matte only means something over the palms)
        k = (extra_m * sky * (1 - F))[..., None]
        scene[:200] = scene[:200] * (1 - k) + base * k
        Image.fromarray(np.clip(scene, 0, 255).round().astype(np.uint8)).save(p, 'webp', quality=90, method=6)
        x0, x1 = 1030, 1530
        pp = os.path.join(PUB, f'palm-plate-{t}.webp')
        plate = np.asarray(Image.open(pp).convert('RGB')).astype(float)
        mm = extra_m[:, x0:x1, None]
        plate[:200] = plate[:200] * (1 - mm) + base[:, x0:x1] * mm
        Image.fromarray(np.clip(plate, 0, 255).round().astype(np.uint8)).save(pp, 'webp', quality=90, method=6)
        print(f'{t}: strip painted into the served scene and the palm plate')
