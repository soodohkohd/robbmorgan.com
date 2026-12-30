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
