#!/usr/bin/python3
"""artifacts/working/sky/mask-afternoon-low.png: the mid-day sky mask carried down to the skyline.

The drifting sky's mask (sky/mask-afternoon.png, make-sky-clouds.py) stops ~15 px above the sea horizon and
the ridge. The mid-day DISTANT clouds stand on the horizon (Robb: lower them to meet it), so mid-day uses this
copy: in every open-sky column the mask runs on down to the sea horizon (y 192) or, in the left window, to the
ridge (found per column in the original picture, where the hills are darker than the sky), eased out over the
last 2 px. Rerun after make-sky-clouds.py.
"""
import os
import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUB = os.path.join(ROOT, 'code', 'public')
HORIZON, MONITOR = 192, (556, 1092)
lum = np.asarray(Image.open(os.path.join(ROOT, 'artifacts', 'background-afternoon.png')).convert('RGB')).astype(np.float64) @ np.array([0.3, 0.59, 0.11])
ridge = np.full(lum.shape[1], HORIZON)
for x in range(MONITOR[0]):
    ref = np.median(lum[128:140, x]); below = np.nonzero(lum[140:215, x] < ref - 25)[0]
    ridge[x] = 140 + (below[0] if len(below) else 52)
ridge[:MONITOR[0]] = [int(np.median(ridge[max(0, x - 3):x + 4])) for x in range(MONITOR[0])]
m = np.asarray(Image.open(os.path.join(ROOT, 'artifacts', 'working', 'sky', 'mask-afternoon.png')).convert('L')).astype(np.float64) / 255
out = m.copy()
for x in range(m.shape[1]):
    # (not within 7 px of a frame / curtain edge: those edges lean, so a column that is sky at y 100 is frame lower
    #  down, and the sky was painted over the window frame's edge there: a step in its line, Robb's red box)
    # (every sky column, the ones beside the curtain too: skipped, they left a strip of bare sky beside the curtain
    #  with a straight edge, cutting the cloud. The window frames are protected by the darkness key below instead)
    if m[100, x] <= 0.02: continue
    # ("solid" relative to the column's own strength: the soft-edged columns beside the curtain are never above 0.9,
    #  were skipped, and kept the old short mask: a strip beside the curtain where the cloud was cut off above the hills)
    solid = np.nonzero(m[:, x] > 0.9 * m[100, x])[0]
    if not len(solid) or (MONITOR[0] <= x <= MONITOR[1] and solid.max() < 140): continue
    y0, y1 = solid.max(), int(ridge[x])
    if y1 > y0: out[y0:y1 + 1, x] = np.clip((y1 - np.arange(y0, y1 + 1)) / 2.0, 0, 1) * m[100, x]
# The mask's edge at the window frames is a soft 5-px ramp that runs ~2 px INTO the dark frame, in straight
# upright pieces, while the frame leans: the sky layer was painted over the frame's edge at part strength,
# which blurred that edge and put small steps in its line (Robb's red box). So, within 8 px of where the mask
# ends, nothing is painted on pixels that are frame in the ORIGINAL picture (dark): the frame keeps its own edge.
gone = m[100] < 0.02
near = np.array([gone[max(0, x - 8):x + 9].any() for x in range(m.shape[1])])
key = np.clip((lum[:m.shape[0]] - 150) / 40, 0, 1)
out[:, near] *= key[:, near]
# The curtain's edge leans: low down, just above the hills, there is open sky in columns that are curtain at y 100 (the
# row the columns are judged by), so the mask was empty there: a block of bare sky beside the curtain, in front of any
# cloud standing there (Robb's red box, twice). Those pixels are found in the ORIGINAL picture itself: between the
# curtain and x 300, rows 128-166, whatever has the brightness of the open sky on its row (the curtain's edge is
# brighter or darker, the hills far darker) is sky.
for y in range(128, 167):
    ref = np.median(lum[y, 300:312])
    if ref < 180: continue                      # (that row is hill already)
    skyish = np.abs(lum[y, 268:300] - ref) < 12        # (wide enough to take in the picture's own faint cloud there)
    for i in range(len(skyish) - 2, -1, -1):    # only what is joined to the open sky on its right
        skyish[i] = skyish[i] and skyish[i + 1]
    out[y, 268:300] = np.maximum(out[y, 268:300], skyish.astype(float))
# (beside the curtain the mask has single columns that dip below both neighbours: each drew a thin upright line through
#  a cloud standing there. A dip is lifted to the lower of its two neighbours.)
for x in range(270, 330):
    out[:, x] = np.maximum(out[:, x], np.minimum(out[:, x - 1], out[:, x + 1]))
Image.fromarray((out * 255).round().astype(np.uint8)).save(os.path.join(ROOT, 'artifacts', 'working', 'sky', 'mask-afternoon-low.png'), optimize=True)
print('ok')
