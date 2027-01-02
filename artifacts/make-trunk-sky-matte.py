#!/usr/bin/python3
"""artifacts/working/ocean/front.png: take the SKY out of palm 1's trunk pieces above the horizon.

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
p = os.path.join(ROOT, 'artifacts', 'working', 'ocean', 'front.png')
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

# ---- the FAR WATER behind palms 1 and 2, from the horizon down to where the ocean layer's own matte begins ----
# make-ocean-flow.py solves the matte only inside the ocean layer (y >= 258); above that row it is solid, so in the
# band of far water between the horizon (193) and 258 each trunk piece was a 20 px block of still water, twice the
# trunk's width. The sailboat (sailboat/) crosses exactly that band: it vanished well before it reached a trunk and
# came back well after it (Robb). Here the alpha in that band becomes the trunk alone: on each row, how dark the
# pixel is against the water on either side of the trunk, soft at the edge. (Palm 3's trunk only begins at y 248,
# under its crown and against the window post: left as it is.)
CENTRES = {                              # trunk centrelines, scene px (as PALM_TRUNKS in landing.ts)
    '1': [(172, 1124), (210, 1121), (250, 1116.5), (300, 1111.5)],
    '2': [(186, 1276.5), (220, 1272), (260, 1265.5), (300, 1261)],
    '3': [(232, 1378), (248, 1374), (260, 1371), (280, 1367.5)],
}
# rows; palm 2's and 3's begin under their skirts (eased in), palm 1's joins the sky pass. Palm 3's trunk only begins
# at y 248, hard against the window post: the water is measured on its LEFT only, and nothing right of POST3 is touched.
BAND = {'1': (190, 260), '2': (186, 260), '3': (232, 260)}
POST3 = 1379
HALF, SIDE = 13, 4                           # px either side that are looked at; the outer SIDE px give the water's brightness
for key, pts in CENTRES.items():
    ys, xs = zip(*pts)
    r0, r1 = BAND[key]
    for y in range(r0, r1):
        cx = int(round(np.interp(y, ys, xs)))
        xr = min(cx + HALF + 1, POST3) if key == '3' else cx + HALF + 1
        row = lum[y, cx - HALF:xr]
        water = np.median(row[:SIDE]) if key == '3' else 0.5 * (np.median(row[:SIDE]) + np.median(row[-SIDE:]))
        trunk = np.clip((water - row) / max(0.45 * water, 1.0), 0.0, 1.0)      # mid-day: water ~145, bark 45-80
        e = 1.0 if key == '1' else min(1.0, (y - r0) / 8.0)
        old = a[y, cx - HALF:xr, 3].astype(float) / 255.0
        a[y, cx - HALF:xr, 3] = np.round(255.0 * (old * (1 - e) + np.minimum(old, trunk) * e)).astype(np.uint8)
Image.fromarray(a).save(p, optimize=True)
print('front.png: sky keyed out round palm 1 trunk', BOX, '; far water keyed out round the three trunks', BAND)
