#!/usr/bin/python3
"""Keep the sky layer OFF the window frames: artifacts/working/sky/mask-morning.png and mask-evening.png, in place.

The sky masks (make-sky-clouds.py) end in a soft ramp a few px wide that runs a little INTO the dark frames, in
straight upright pieces, while the frames lean. So the sky layer (the empty sky, and any cloud passing) was painted
over the frames' edges at part strength: a lighter strip beside a frame, and small steps in its line (Robb, Dec 21,
twice: "stay mindful of the window frames"). Within 8 px of where a mask ends, it is now cut wherever the ORIGINAL
picture is frame (dark against that scene's sky), so the frame keeps its own edge. mask-afternoon-low.png gets the
same in make-low-sky-mask.py. The night uses the evening's mask.
Safe to run twice. RERUN after make-sky-clouds.py.
"""
import os
import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SKY = os.path.join(ROOT, 'artifacts', 'working', 'sky')
def post_fill(out):
    """The right window's POST (scene x ~1374-1432) is covered by a still copy of itself, .mullion-patch, drawn above the
    sky. So under it the sky layer simply carries on: the mask is filled right across the post, row by row, with the
    value just left of it. Cut at the post's edge instead, the layer ended in small steps, and the patch's own edge
    showed 1-2 px of bare sky beside a cloud: a light line down the post's left side (Robb, Dec 21)."""
    for y in range(out.shape[0]):
        v = out[y, 1366]
        if v > 0.02: out[y, 1368:1436] = np.maximum(out[y, 1368:1436], v)

for t in ('morning', 'evening'):
    p = os.path.join(SKY, f'mask-{t}.png')
    m = np.asarray(Image.open(p).convert('L')).astype(float) / 255
    lum = np.asarray(Image.open(os.path.join(ROOT, 'artifacts', f'background-{t}.png')).convert('RGB')).astype(float)[:m.shape[0]] @ np.array([0.3, 0.59, 0.11])
    S = np.median(lum[m > 0.9])
    key = np.clip((lum - 0.35 * S) / (0.25 * S), 0, 1)
    gone = m[100] < 0.02
    near = np.array([gone[max(0, x - 8):x + 9].any() for x in range(m.shape[1])])
    out = m.copy(); out[:, near] *= key[:, near]
    post_fill(out)
    Image.fromarray((out * 255).round().astype(np.uint8)).save(p, optimize=True)
    print(t, 'columns touched:', int(near.sum()), 'mean change:', round(float(np.abs(out - m).mean()), 5))

# ... and the mid-day mask (built by make-low-sky-mask.py): the fill under the post only
p = os.path.join(SKY, 'mask-afternoon-low.png')
m = np.asarray(Image.open(p).convert('L')).astype(float) / 255
post_fill(m)
Image.fromarray((m * 255).round().astype(np.uint8)).save(p, optimize=True)
print('afternoon-low: post filled')
