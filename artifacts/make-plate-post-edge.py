#!/usr/bin/python3
"""code/public/palm-plate-<time>.webp: a clean edge along the RIGHT side of the window post, horizon to ocean layer.

The palm clean plate (make-palm-plates.py) lies over the scene from x 1030 to 1530. Beside the post's right edge,
between the horizon (y 193) and the top of the moving ocean (y 258), its fill left a soft ramp 4-5 px wide where the
scene itself goes from post to water in one pixel: a smudge down the post's edge (Robb, Dec 22 2026).

Here, on each of those rows, the plate right of the post's measured edge is set to the plate's own water colour a few
px further out (level water: one row is one colour there), the pixel the edge crosses is mixed by how much of it is
post, and left of the edge the plate takes the scene's post pixels. In place; run once (each run re-encodes).
Run after make-palm-plates.py and anything else that rewrites the plates.
"""
import os
import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUB = os.path.join(ROOT, 'code', 'public')
X0 = 1030                                   # the plate's left edge in the scene
edge = lambda y: 1428.96 - 0.0256 * y       # the post's right edge, scene px (measured; as .mullion-patch)
ROWS, REF, EASE = (193, 260), 8, 5          # rows; the water colour is taken REF px right of the edge; eased in over EASE rows

for t in ('morning', 'afternoon', 'evening', 'night'):
    pp = os.path.join(PUB, f'palm-plate-{t}.webp')
    plate = np.asarray(Image.open(pp).convert('RGB')).astype(float)
    scene = np.asarray(Image.open(os.path.join(PUB, f'desk-scene-{t}.webp')).convert('RGB')).astype(float)
    for y in range(*ROWS):
        e = edge(y); xe = int(np.floor(e)); frac = e - xe            # pixel xe is `frac` post, the rest water
        water = plate[y, xe + REF - X0:xe + REF + 3 - X0].mean(0)
        post = scene[y, xe - 3]
        k = min(1.0, (y - ROWS[0] + 1) / EASE)
        new = plate[y].copy()
        new[xe - 4 - X0:xe - X0] = scene[y, xe - 4:xe]
        new[xe - X0] = post * frac + water * (1 - frac)
        for i in range(1, REF):                                       # back to the plate's own pixels by REF
            w = max(0.0, (i - (REF - 3)) / 3.0)
            new[xe + i - X0] = water * (1 - w) + plate[y, xe + i - X0] * w
        plate[y] = plate[y] * (1 - k) + new * k
    Image.fromarray(np.clip(plate, 0, 255).round().astype(np.uint8)).save(pp, 'webp', quality=92, method=6)
    print(t, 'ok')
