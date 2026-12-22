#!/usr/bin/python3
"""code/public/ocean/front.png: take the SKY out of palm 1's trunk pieces above the horizon.

The trunk segments (.palm-trunk) are pieces of the scene +-10 px round the trunk's centreline, masked by front.png.
Above the horizon that mask was solid, so each piece carried a strip of still sky on both sides of the trunk; the
mid-day cloud remnants that drift along the horizon right of the monitor were cut off in a pale block round the trunk.
Here the mask's alpha in that small area becomes the trunk itself (dark against the bright sky), soft at its edge.

Run AFTER make-ocean-flow.py (which writes front.png). Reads the ORIGINAL scene in artifacts/, never edits it.
"""
import os
import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BOX = (1092, 156, 1152, 193)      # x0, y0, x1, y1 scene px: palm 1's trunk from under its skirt down to the horizon
src = Image.open(os.path.join(ROOT, 'artifacts', 'background-afternoon.png')).convert('RGB')
p = os.path.join(ROOT, 'code', 'public', 'ocean', 'front.png')
m = Image.open(p).convert('RGBA')
if src.size != m.size:
    src = src.resize(m.size, Image.LANCZOS)
lum = np.asarray(src).astype(float).mean(2)
a = np.asarray(m).copy()
x0, y0, x1, y1 = BOX
trunk = np.clip((205.0 - lum[y0:y1, x0:x1]) / 60.0, 0.0, 1.0)          # sky ~222, trunk 45-100
# ease the change in over the box's top rows so the skirt above is untouched and no line shows
ease = np.clip((np.arange(y1 - y0) / 8.0), 0.0, 1.0)[:, None]
old = a[y0:y1, x0:x1, 3].astype(float) / 255.0
a[y0:y1, x0:x1, 3] = np.round(255.0 * (old * (1 - ease) + np.minimum(old, trunk) * ease)).astype(np.uint8)
Image.fromarray(a).save(p, optimize=True)
print('front.png: sky keyed out round palm 1 trunk', BOX)
