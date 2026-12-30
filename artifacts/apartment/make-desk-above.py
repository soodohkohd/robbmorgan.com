#!/usr/bin/env python3
"""rooms/desk-above-<time>.webp: the desk photo carried on upward (sky, posts, curtain), for the moment in a turn when the
eyes come up from the desk. Its top rows drawn out; seen for a few frames only."""
import os
import numpy as np
from PIL import Image, ImageFilter
P = os.path.dirname(os.path.abspath(__file__)) + '/../../code/public/'
for t in ('morning', 'afternoon', 'evening', 'night'):
    a = np.asarray(Image.open(f'{P}desk-palms-{t}.webp').convert('RGB')).astype(float); row = a[3:7].mean(0)
    im = Image.fromarray(np.repeat(row[None], 170, 0).clip(0, 255).astype('uint8')); im.save(f'{P}rooms/desk-above-{t}.webp', 'webp', quality=85)
# ... and in rain, storm and fog: what the desk's own top rows show then (the shots of air.cjs: make-desk-above.py <its out dir>)
import glob, sys
if len(sys.argv) > 1:
    for w in ('rain', 'storm', 'fog'):
        for t in ('morning', 'afternoon', 'evening', 'night'):
            a = np.median([np.asarray(Image.open(f).convert('RGB')).astype(float)[3:26] for f in sorted(glob.glob(f'{sys.argv[1]}/{w}-{t}-desk-*.png'))], 0); row = np.median(a, 0)
            Image.fromarray(np.repeat(row[None], 170, 0).clip(0, 255).astype('uint8')).save(f'{P}rooms/desk-above-{w}-{t}.webp', 'webp', quality=85)
