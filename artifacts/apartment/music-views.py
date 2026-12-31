#!/usr/bin/env python3
"""music/*.png (what the image model made) -> views/music-<n|e|s|w>-<time>.png, and the living room's south wall with its Music door OPEN:
views/living-s-<time>.png gets only that doorway, from music/living-s-open-<time>.png. Then finish.py music-n music-e music-s music-w living-s.
Also rooms/music-s-mask.png: the glass of the window, without the vase and the plant that stand before it. Needs scipy."""
import os, shutil
import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter as G
import sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from hill_trees import bare
H = os.path.dirname(os.path.abspath(__file__)); T = ('morning', 'afternoon', 'evening', 'night'); op = lambda f: np.asarray(Image.open(f).convert('RGB').resize((1536, 1024), Image.LANCZOS)).astype(float)
os.makedirs(H + '/music/closed', exist_ok=True)
yy, xx = np.mgrid[:1024, :1536]
def dark_head(a):
    """The strip under the window's head was lit pale from below (Robb: not liking it): the frame's own dark steel, with a faint lip at the glass."""
    steel = np.median(a[84:89, 470:1070], 0).mean(0); x = np.arange(462, 1074); r = np.arange(90, 103)
    k = np.interp(r, [90, 91, 94, 100, 101, 102], [1, 1.12, 1.0, .9, 1.55, 1.0]); new = steel * k[:, None, None] * (1 + np.random.default_rng(2).normal(0, .03, (13, len(x), 1)))
    a[90:103, 462:1074] = np.minimum(a[90:103, 462:1074], new); return a
for t in T:
    for v in 'nesw':
        a = op(f'{H}/music/music-{v}-{t}.png')
        if v == 's': a = bare(dark_head(a), t)      # (the palm and the big tree move: hill_trees.py)
        if v == 'w':     # the open door's edge at the right was nearly black, under the arrow and the Scene button: lit now as the same door is in the
            # next view (Robb: lightened, not removed), whose first columns go on across the corner
            n, x0 = op(f'{H}/music/music-n-{t}.png'), 1507; x = np.arange(x0, 1536); f = np.clip((x - x0 + 1) / 3, 0, 1)[None, :, None]; a[:, x] = a[:, x] * (1 - f) + n[:, 1535 - x] * f
        Image.fromarray(a.astype('uint8')).save(f'{H}/views/music-{v}-{t}.png')
    shut, f = f'{H}/music/closed/living-s-{t}.png', f'{H}/views/living-s-{t}.png'
    if not os.path.exists(shut): shutil.copy(f, shut)
    a, b = op(shut), op(f'{H}/music/living-s-open-{t}.png')
    # the casing's outer edge is the seam: the wall beside it stays as it was
    m = np.clip(np.minimum.reduce([xx - 134, 503 - xx, yy - 124]) / 4, 0, 1) * np.clip((985 - yy) / 90, 0, 1)
    ring = (np.abs(np.clip(np.maximum.reduce([134 - xx, xx - 503, 124 - yy]), -99, 99) - 14) < 12) & (yy < 880) & (yy > 105)
    k = a[ring].mean(0) / b[ring].mean(0); print(t, k.round(3)); m = m[..., None]
    Image.fromarray((a * (1 - m) + (b * k).clip(0, 255) * m).clip(0, 255).astype('uint8')).save(f)
S = 4; im = Image.new('L', (1536 * S, 1024 * S)); d = ImageDraw.Draw(im); P = lambda x, y: ((27 + x / 32.61) * 15.36 * S, (79 + (2 + y / 18.35) * 8.66) * S)
for x0, x1 in ((120, 509), (543, 957), (989, 1377)): d.rectangle((*P(x0, 13), *P(x1, 713)), fill=255)
vase = [(168, 573), (252, 573), (243, 588), (226, 625), (222, 655), (245, 683), (261, 712), (258, 730), (160, 730), (157, 712), (175, 683), (198, 655), (196, 625), (182, 590)]
plant = [(1186, 684), (1222, 690), (1246, 690), (1232, 667), (1212, 650), (1230, 650), (1262, 678), (1266, 664), (1240, 641), (1219, 622), (1248, 636), (1282, 666), (1279, 640), (1268, 608), (1254, 577), (1274, 605), (1287, 648), (1283, 610), (1280, 579), (1291, 615), (1297, 650), (1305, 610), (1319, 572), (1317, 605), (1309, 650), (1322, 625), (1339, 596), (1331, 630), (1319, 660), (1345, 640), (1369, 627), (1350, 650), (1334, 671), (1372, 650), (1336, 690), (1391, 667), (1366, 686), (1395, 730), (1210, 730), (1215, 700)]
for p in (vase, plant): d.polygon([P(*q) for q in p], fill=0)
m = im.resize((1536, 1024), Image.LANCZOS); o = Image.new('RGBA', m.size, (255, 255, 255, 0)); o.putalpha(m); o.save(H + '/../../code/public/rooms/music-s-mask.png')
