#!/usr/bin/python3
"""code/public/glass/rim.png: where things in the office catch the light of a lightning flash.

The flash comes in through the window BEHIND the desk, so what stands in front of the glass (radio, books, mug,
succulent, monitor, picture frame, the desk's far edge) is lit along its TOP edge: a thin rim. This is that rim, as
alpha: every pixel that is not glass but has glass just above it, strongest right at the edge, bright for 3 px, a soft fall of light to 14 px in.
Built from the glass masks (make-glass-masks.py); rerun if they change. One file for all four times (same geometry).
"""
import os
import numpy as np
from PIL import Image, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
G = os.path.join(ROOT, 'code', 'public', 'glass')
def alpha(name):
    im = Image.open(os.path.join(G, name))
    a = np.asarray(im.split()[-1] if im.mode in ('RGBA', 'LA') else im.convert('L')).astype(float) / 255.0
    return a
glass = np.maximum(alpha('mask-afternoon.png'), alpha('wet-afternoon.png'))
glass = (glass > 0.2).astype(float)
H, W = glass.shape
rim = np.zeros_like(glass)
DEPTH = 14
for d in range(1, DEPTH + 1):
    up = np.zeros_like(glass); up[d:] = glass[:-d]
    # bright for the first 3 px, then a soft fall of light down the object's face to 14 px
    rim = np.maximum(rim, up * (1.0 if d <= 3 else 0.55 * (1 - (d - 3) / (DEPTH - 3)) ** 1.5))
rim *= (1 - glass)
rim[: int(H * 0.08)] = 0                                   # nothing along the top of the window frame
rim[:430, 1370:1440] = 0                                   # nor stray specks down the right window's post
rim[112:157, 555:1101] = 0                                 # nor on the MONITOR (Robb, Dec 22 2026: its top edge and corner lit up in a flash, out of place)
out = Image.fromarray((rim * 255).round().astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.8))
rgba = Image.merge('RGBA', [Image.new('L', out.size, 255)] * 3 + [out])
rgba.save(os.path.join(G, 'rim.png'), optimize=True)
print('glass/rim.png', rgba.size)
