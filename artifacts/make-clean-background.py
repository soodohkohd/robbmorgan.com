#!/usr/bin/python3
"""code/public/desk-scene-<time>.webp: the baked background made CLEAN on its own (Robb, Dec 22 2026).

make-baked-scene.py laid the palm clean plate into the scene. The plate was only ever meant to sit UNDER other layers,
and looked at by itself it had three kinds of damage, which showed whenever a layer above was a frame late:
  1. the right window POST: a break across it at the horizon and smears along its edges (the plate's fills ran over it);
  2. where the three tall TRUNKS were painted out: pale upright stripes down the water and the trees;
  3. a pale smear in the sky against the post's left edge, where palm 3's crown was taken out.

Here, in place:
  1. the post is put back whole from the ORIGINAL picture (artifacts/background-<time>.png, never edited), inside its
     measured edges (left 1387.0 - 0.0258 y, right 1428.96 - 0.0256 y), the edge pixels mixed by coverage;
  2. each trunk's stripe is refilled, row by row: only the pixels the plate painted (found by comparing with the
     original), from the clean pixels on both sides of them (a straight blend across the gap plus the fine texture
     of the clean water beside it); never sampling the monitor or the post;
  3. the smear beside the post is refilled from the sky just left of it on the same row.

Run ONCE, after make-baked-scene.py (each run re-encodes the four files).
"""
import os
import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUB = os.path.join(ROOT, 'code', 'public')
left = lambda y: 1387.0 - 0.0258 * y
right = lambda y: 1428.96 - 0.0256 * y
POST_ROWS = (0, 452)
TRUNKS = {            # centrelines, scene px (as PALM_TRUNKS in landing.ts): (y, x)
    '1': [(172, 1124), (210, 1121), (250, 1116.5), (300, 1111.5), (352, 1103.5), (360, 1102)],
    '2': [(186, 1276.5), (220, 1272), (260, 1265.5), (300, 1261), (340, 1257), (360, 1255), (380, 1254), (410, 1252), (432, 1251)],
    '3': [(248, 1374), (260, 1371), (280, 1367.5), (300, 1363), (320, 1359), (340, 1355.5), (360, 1351.5), (380, 1347), (400, 1343), (412, 1341)],
}
HALF, SIDE = 13, 4     # the stripe is +-HALF px; each side's colour is the mean of SIDE px just outside it

for t in ('morning', 'afternoon', 'evening', 'night'):
    p = os.path.join(PUB, f'desk-scene-{t}.webp')
    a = np.asarray(Image.open(p).convert('RGB')).astype(float)
    orig = np.asarray(Image.open(os.path.join(ROOT, 'artifacts', f'background-{t}.png')).convert('RGB')).astype(float)

    # 2. the trunks' stripes: ONLY the pixels the plate painted over a trunk (they differ from the original, where
    #    the dark trunk still stands), so the small palms and the water beside the stripe are left exactly as they are
    for key, pts in TRUNKS.items():
        ys, xs = zip(*pts)
        for y in range(ys[0] - 4, ys[-1] + 6):
            cx = int(round(np.interp(y, ys, xs)))
            x0, x1 = cx - HALF, cx + HALF
            hole = np.abs(a[y, x0:x1 + 1] - orig[y, x0:x1 + 1]).max(1) > 14
            if not hole.any(): continue
            i0, i1 = np.argmax(hole), len(hole) - 1 - np.argmax(hole[::-1])     # first and last painted pixel
            g0, g1 = x0 + i0 - 1, x0 + i1 + 1                                     # the clean pixels either side
            okL = g0 - SIDE > 1088                                                # (not the monitor)
            okR = g1 + SIDE < left(y) - 2                                         # (not the window post)
            L = a[y, g0 - SIDE + 1:g0 + 1].mean(0) if okL else None
            R = a[y, g1:g1 + SIDE].mean(0) if okR else None
            if L is None and R is None: continue
            if L is None: L = R
            if R is None: R = L
            n = g1 - g0 - 1
            w = (np.arange(n) + 0.5)[:, None] / n
            fill = L * (1 - w) + R * w
            # the fine texture of clean water beside it (right of trunks 1 and 2, left of trunk 3), kept gentle
            tex = a[y, g1 + SIDE:g1 + SIDE + n] if key != '3' else a[y, g0 - SIDE - n:g0 - SIDE]
            # (open water only, above y 330: lower down the strip beside it is trees and surf, and its texture drew streaks)
            if y < 330 and len(tex) == n and (key == '3' or g1 + SIDE + n < left(y) - 2):
                fill += 0.6 * np.clip(tex - tex.mean(0), -18, 18)
            a[y, g0 + 1:g1] = fill

    # 3. the smear against the post's left edge, where palm 3's crown was
    for y in range(60, 250):
        e = int(np.floor(left(y)))
        ref = a[y, e - 26:e - 18].mean(0)
        k = min(1.0, (y - 60) / 10.0, (250 - y) / 10.0)
        for i, x in enumerate(range(e - 18, e + 1)):
            m = k * min(1.0, (i + 1) / 6.0)
            a[y, x] = a[y, x] * (1 - m) + ref * m

    # 1. the post, whole, from the original
    for y in range(*POST_ROWS):
        l, r = left(y), right(y)
        xl, xr = int(np.floor(l)), int(np.floor(r))
        a[y, xl + 1:xr] = orig[y, xl + 1:xr]
        fl = 1 - (l - xl)                                                # how much of pixel xl is post
        a[y, xl] = a[y, xl] * (1 - fl) + orig[y, xl + 1] * fl
        fr = r - xr
        a[y, xr] = a[y, xr] * (1 - fr) + orig[y, xr - 1] * fr

    Image.fromarray(np.clip(a, 0, 255).round().astype(np.uint8)).save(p, 'webp', quality=90, method=6)
    print(t, 'ok')
