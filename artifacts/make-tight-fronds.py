#!/usr/bin/python3
"""No pale halo round the palm fronds where a cloud passes behind them: artifacts/working/sky-plane/fronds-<morning|evening>.png, in place.

The frond masks (make-palm-frond-covers.py) are SOFT: a frond's blurry edge is partly see-through. Those edge pixels
are half frond, half the photo's own (cloudless) sky, so over a darker cloud drifting behind the palm they showed as a
pale rim round every leaf (Robb's red circle, Dec 21). The faint outer part of that edge is dropped here: alpha below
40% goes, the rest is re-ramped, so a leaf keeps a soft edge but not the halo. Only inside the crowns' area (the mask
is solid everywhere else). The scenes with moving clouds behind the palms only: morning and evening.
Run ONCE after make-palm-frond-covers.py (running it again would tighten further).
"""
import os
import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
for t in ('morning', 'evening'):
    p = os.path.join(ROOT, 'artifacts', 'working', 'sky-plane', f'fronds-{t}.png')
    im = np.asarray(Image.open(p).convert('RGBA')).copy()
    a = im[:250, 1010:1490, 3].astype(float) / 255
    q = np.clip((a - 0.4) / 0.45, 0, 1)
    im[:250, 1010:1490, 3] = (255 * q * q * (3 - 2 * q)).round().astype(np.uint8)
    Image.fromarray(im, 'RGBA').save(p, optimize=True)
    print(t, 'ok')
