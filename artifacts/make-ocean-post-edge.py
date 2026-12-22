#!/usr/bin/python3
"""code/public/ocean/mask-<time>.png: let the moving water run UNDER the window post's two edges.

make-ocean-flow.py ends the ocean layer on a soft matte at everything in front of the water. At the window post that
left the last 2-3 px before the post as a blend of moving water and the still photo underneath; in the surf the two
disagree (moving foam beside still blue water, or the other way round), and it showed as a wobbling fringe down the
post's lower left edge (Robb). Near the shore line the outline was ragged there too.

The post has its own exact, static patch on top (.mullion-patch, cut to the post's measured edges), so the water does
not need to stop at the post at all: here the mask's R channel (where the layer shows) is carried on, at the strength
the open water has a few px away, to 2.5 px INSIDE each of the post's edges. The only edge left is the post's own.
Rows with no water beside the post (a trunk, the beach) are left alone: the strength is taken from that row.

Run AFTER make-ocean-flow.py (which writes the masks). The water textures already have the post painted out with
water, so there is real water to show under its edges.
"""
import os
import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
X0, Y0 = 1076, 244                       # the ocean layer's box (as BOX in make-ocean-flow.py)
TOP = 258                                # the matte begins here
# the post's edges, scene px, measured row by row in three scenes (as .mullion-patch in styles.scss)
left = lambda y: 1387.0 - 0.0258 * y
right = lambda y: 1428.96 - 0.0256 * y
UNDER, NEAR, FAR = 2.5, 5, 9             # px carried under the post; the open water is sampled NEAR..FAR px from its edge

for t in ('morning', 'afternoon', 'evening', 'night'):
    p = os.path.join(ROOT, 'code', 'public', 'ocean', f'mask-{t}.png')
    m = np.asarray(Image.open(p).convert('RGB')).copy()
    rows = 0
    for y in range(TOP, Y0 + m.shape[0]):
        r = m[y - Y0, :, 0]
        for edge, side in ((left(y), -1), (right(y), 1)):
            a, b = sorted((edge + side * NEAR, edge + side * FAR))
            ref = int(np.median(r[int(round(a)) - X0:int(round(b)) - X0 + 1]))
            if ref < 40:
                continue                 # no water beside the post on this row
            a, b = sorted((edge + side * (NEAR - 1), edge - side * UNDER))
            seg = r[int(np.floor(a)) - X0:int(np.ceil(b)) - X0 + 1]
            seg[:] = np.maximum(seg, ref)
            rows += 1
    Image.fromarray(m).save(p, optimize=True)
    print(f'mask-{t}.png: water carried under the post on {rows} row-edges')
