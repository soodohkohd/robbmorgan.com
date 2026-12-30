#!/usr/bin/python3
"""The feet of the three tall trunks in the served backgrounds (Robb, Dec 30 2026: pale lines across the trunks).
desk-scene-<time>.webp has the trunks painted out; at each foot, where the fill met the trunk that is still there, a few
rows were left mangled (pale bars across the trunk, smears beside it), right under the end of the moving trunk pieces.
Those rows are put back from desk-palms-<time>.webp, the same picture with its trunks: at its foot a trunk does not move,
so the painted stub and the moving piece over it are the same pixels. In place; run after make-clean-background.py.

Usage: /usr/bin/python3 artifacts/make-trunk-feet.py
"""
import os
import numpy as np
from PIL import Image
PUB = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'code', 'public')
FEET = [(1102, 360), (1251, 432), (1341, 412)]            # x, y where each trunk's pieces end (landing.ts PALM_TRUNKS)
UP, DOWN, HALF = 5, 10, 36
for t in ('morning', 'afternoon', 'evening', 'night'):
    p = os.path.join(PUB, f'desk-scene-{t}.webp')
    a = np.asarray(Image.open(p).convert('RGB')).astype(float)
    b = np.asarray(Image.open(os.path.join(PUB, f'desk-palms-{t}.webp')).convert('RGB')).astype(float)
    for x, y in FEET:
        yy, xx = np.mgrid[y - UP:y + DOWN, max(x - HALF, 1086):x + HALF]
        w = np.clip((HALF - np.abs(xx - x)) / 5, 0, 1)[..., None]             # eased in from the sides
        s = np.s_[y - UP:y + DOWN, max(x - HALF, 1086):x + HALF]
        a[s] = a[s] * (1 - w) + b[s] * w
    Image.fromarray(a.clip(0, 255).round().astype(np.uint8)).save(p, 'webp', quality=92, method=6)
    print(t, os.path.getsize(p))
