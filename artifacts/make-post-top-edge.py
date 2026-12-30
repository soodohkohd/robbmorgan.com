#!/usr/bin/python3
"""Straight edges for the window post against the SKY in the served backgrounds (Robb, Dec 30 2026: "extra shading on the
left side of the window pane"). In desk-scene-<time>.webp the post's thin outer lip was still painted from the top down
to y ~65 and gone below it, a step 3 px wide (worst in the morning), and a smear stood along its right side. The drawn
sky covers that; in a storm and in fog there is no drawn sky, and it showed as a dark strip beside the post.
Everything outside the post's measured edges (the same line .mullion-patch is cut to, styles.scss) becomes that row's
own sky, down to the horizon. In place; run once, after anything that rewrites the backgrounds.

Usage: /usr/bin/python3 artifacts/make-post-top-edge.py [OUTDIR]
"""
import os, sys
import numpy as np
from PIL import Image
PUB = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'code', 'public')
OUT = sys.argv[1] if len(sys.argv) > 1 else PUB
for t in ('morning', 'afternoon', 'evening', 'night'):
    f = f'desk-scene-{t}.webp'
    a = np.asarray(Image.open(os.path.join(PUB, f)).convert('RGB')).astype(float)
    skyL = np.median(a[:195, 1366:1376], axis=1); skyR = np.median(a[:195, 1436:1446], axis=1)
    for s in (skyL, skyR):                                  # (the rows' sky, smoothed: no streaks)
        s[2:186] = sum(s[i:184 + i] for i in range(5)) / 5
    for y in range(1 if t == 'evening' else 0, 195):    # (the evening picture has a dark border row at the top: kept)
        l, r = 1387.0 - 11.3 * y / 440, 1428.5 - 11.2 * y / 440
        inL, inR = a[y, int(np.ceil(l))].copy(), a[y, int(r) - 1].copy()      # the post's own colour just inside each edge
        for x in range(1376, int(np.ceil(l))):
            c = np.clip(x + 1 - l, 0, 1); a[y, x] = skyL[y] * (1 - c) + inL * c
        for x in range(int(r), 1436):
            c = np.clip(r - x, 0, 1); a[y, x] = skyR[y] * (1 - c) + inR * c
    p = os.path.join(OUT, f)
    Image.fromarray(a.clip(0, 255).round().astype(np.uint8)).save(p, 'webp', quality=90, method=6)
    print(t, os.path.getsize(p))
