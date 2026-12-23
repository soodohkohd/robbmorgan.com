#!/usr/bin/python3
"""Paint the small white speck out of the bay in the left window (Robb, Dec 22 2026: "the random white dot-like
static mark, get rid of it"). It is in the photo itself (morning and mid-day; scene px ~462,266), and stood out as a
fixed dot once waves moved across the bay. The water round it is laid over it: a patch from just to the left and one
from just to the right, averaged, eased in over 3 px. Rewrites code/public/desk-scene-<time>.webp IN PLACE; run once
(again only if those files are rebuilt from the originals). The surf loop's frames are transparent there.
"""
import os
import numpy as np
from PIL import Image
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CX, CY, RX, RY = 462, 266, 7, 5          # the speck's place and the half-size of the patch (scene px)
for t in ('morning', 'afternoon'):
    p = os.path.join(ROOT, 'code', 'public', f'desk-scene-{t}.webp')
    im = Image.open(p).convert('RGB')
    a = np.asarray(im).astype(np.float32)
    # the speck itself: the whitest pixel near the expected place
    win = a[CY - 6:CY + 7, CX - 8:CX + 9].min(axis=2)
    dy, dx = np.unravel_index(win.argmax(), win.shape)
    cx, cy = CX - 8 + dx, CY - 6 + dy
    y0, y1, x0, x1 = cy - RY, cy + RY + 1, cx - RX, cx + RX + 1
    w = 2 * RX + 1
    fill = 0.5 * (a[y0:y1, x0 - w:x1 - w] + a[y0:y1, x0 + w:x1 + w])
    yy, xx = np.mgrid[-RY:RY + 1, -RX:RX + 1]
    k = np.clip(np.minimum((RX - np.abs(xx)) / 3.0, (RY - np.abs(yy)) / 3.0), 0, 1)[..., None]
    a[y0:y1, x0:x1] = a[y0:y1, x0:x1] * (1 - k) + fill * k
    Image.fromarray(a.round().clip(0, 255).astype(np.uint8)).save(p, 'webp', quality=92, method=6)
    print(t, 'speck at', cx, cy)
