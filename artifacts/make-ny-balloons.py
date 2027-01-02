#!/usr/bin/python3
"""New Year's balloons (tag `new-year-balloons`): the balloon bouquet from the
photo Robb supplied (artifacts/new-year/balloons-source.png), cut out of its
white background: the background is the near-white region connected to the
image border (so the white centre balloon, the silver highlights and the
ribbons inside the bouquet stay), feathered, white un-mixed from the edge.
Output: artifacts/retired/ny-balloons/balloons.png (cropped).
Usage: /usr/bin/python3 artifacts/make-ny-balloons.py
"""
import os
from PIL import Image, ImageDraw, ImageFilter
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'artifacts', 'new-year', 'balloons-source.png')
OUT = os.path.join(ROOT, 'artifacts', 'retired', 'ny-balloons', 'balloons.png')

a = np.asarray(Image.open(SRC).convert('RGB')).astype(np.float32)
near = (a.min(2) >= 246).astype(np.uint8) * 255
m = Image.fromarray(near).copy()
H, W = near.shape
for x in range(0, W, 7):                       # seed the flood all round the border
    for p in ((x, 0), (x, H - 1)):
        if m.getpixel(p) == 255: ImageDraw.floodfill(m, p, 128)
for y in range(0, H, 7):
    for p in ((0, y), (W - 1, y)):
        if m.getpixel(p) == 255: ImageDraw.floodfill(m, p, 128)
bg = np.asarray(m) == 128
# white background trapped BETWEEN balloons (not connected to the border):
# near-white pockets that are small. The white centre balloon is one big
# near-white area, so it stays.
from collections import deque as _dq
nw = (a.min(2) >= 252) & ~bg                     # pure background white only (balloon whites are shaded)
plab = np.zeros(nw.shape, np.int32); pk = 0
for yy, xx in zip(*np.nonzero(nw)):
    if plab[yy, xx]: continue
    pk += 1; q = _dq([(yy, xx)]); plab[yy, xx] = pk; pts = []
    while q:
        p_, s_ = q.popleft(); pts.append((p_, s_))
        for p2, s2 in ((p_+1, s_), (p_-1, s_), (p_, s_+1), (p_, s_-1)):
            if 0 <= p2 < H and 0 <= s2 < W and nw[p2, s2] and not plab[p2, s2]:
                plab[p2, s2] = pk; q.append((p2, s2))
    if 40 <= len(pts) < 2500:
        for p_, s_ in pts: bg[p_, s_] = True
# thin things (curly ribbons, knots, specks): a morphological opening keeps
# only thick balloon bodies; AND with the original keeps their crisp edges
thick = Image.fromarray(((~bg) * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(9)).filter(ImageFilter.MaxFilter(11))
bg = bg | (np.asarray(thick) == 0)
# drop the curly ribbons' small broken pieces: keep only big parts (the balloons)
from collections import deque
objm = ~bg
lab = np.zeros(objm.shape, np.int32); sizes = {}; k = 0
for yy, xx in zip(*np.nonzero(objm)):
    if lab[yy, xx]: continue
    k += 1; q = deque([(yy, xx)]); lab[yy, xx] = k; n = 0
    while q:
        p_, s_ = q.popleft(); n += 1
        for p2, s2 in ((p_+1, s_), (p_-1, s_), (p_, s_+1), (p_, s_-1)):
            if 0 <= p2 < H and 0 <= s2 < W and objm[p2, s2] and not lab[p2, s2]:
                lab[p2, s2] = k; q.append((p2, s2))
    sizes[k] = n
big = [k_ for k_, n in sizes.items() if n > 6000]
obj = np.isin(lab, big).astype(np.uint8) * 255
alpha = np.asarray(Image.fromarray(obj).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.8))).astype(np.float32) / 255
# soft edge: un-mix the white so no pale fringe
al = np.maximum(alpha, 0.15)[..., None]
rgb = np.where(alpha[..., None] < 0.98, np.clip((a - 255 * (1 - al)) / al, 0, 255), a)
out = Image.fromarray(np.dstack([rgb, alpha * 255]).astype(np.uint8))
out = out.crop(out.getbbox())
# the balloons' necks / knots / ribbon tails (the strings are drawn in the
# page instead): erased, image px in the cropped output
o = np.asarray(out).copy()
for x0, y0, x1, y1 in [(110, 200, 145, 250), (335, 428, 385, 482), (138, 440, 172, 482), (226, 362, 266, 400)]:
    o[y0:y1, x0:x1, 3] = 0
# then drop any small pieces left after the erase (specks)
vis = o[..., 3] > 30
lab2 = np.zeros(vis.shape, np.int32); keep2 = np.zeros(vis.shape, bool); kk = 0
for yy, xx in zip(*np.nonzero(vis)):
    if lab2[yy, xx]: continue
    kk += 1; q = deque([(yy, xx)]); lab2[yy, xx] = kk; pts = []
    while q:
        p_, s_ = q.popleft(); pts.append((p_, s_))
        for p2, s2 in ((p_+1, s_), (p_-1, s_), (p_, s_+1), (p_, s_-1)):
            if 0 <= p2 < vis.shape[0] and 0 <= s2 < vis.shape[1] and vis[p2, s2] and not lab2[p2, s2]:
                lab2[p2, s2] = kk; q.append((p2, s2))
    if len(pts) > 3000:
        for p_, s_ in pts: keep2[p_, s_] = True
keep2 = np.asarray(Image.fromarray((keep2 * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(3))) > 0
o[..., 3] = np.where(keep2, o[..., 3], 0)
out = Image.fromarray(o)
out = out.crop(out.getbbox())
os.makedirs(os.path.dirname(OUT), exist_ok=True)
out.save(OUT, optimize=True)
print('balloons.png', out.size)

# split the two SILVER balloons (separate pieces in the bouquet) onto their
# own layers, same canvas, so each can sway on its own string
ob = np.asarray(out)
vis = ob[..., 3] > 60
lab3 = np.zeros(vis.shape, np.int32); comps = []; kk = 0
for yy, xx in zip(*np.nonzero(vis)):
    if lab3[yy, xx]: continue
    kk += 1; q = deque([(yy, xx)]); lab3[yy, xx] = kk; n = 0
    while q:
        p_, s_ = q.popleft(); n += 1
        for p2, s2 in ((p_+1, s_), (p_-1, s_), (p_, s_+1), (p_, s_-1)):
            if 0 <= p2 < vis.shape[0] and 0 <= s2 < vis.shape[1] and vis[p2, s2] and not lab3[p2, s2]:
                lab3[p2, s2] = kk; q.append((p2, s2))
    comps.append((n, kk))
comps.sort(reverse=True)
grow = lambda m: np.asarray(Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(5))) > 0
main_m = grow(lab3 == comps[0][1])
silvers = sorted([grow(lab3 == k_) for _, k_ in comps[1:3]], key=lambda m: -np.nonzero(m)[1].mean())   # right one first
for name, m in [('balloons-main.png', main_m), ('balloon-silver-r.png', silvers[0]), ('balloon-silver-l.png', silvers[1])]:
    o2 = ob.copy(); o2[..., 3] = np.where(m, o2[..., 3], 0)
    Image.fromarray(o2).save(os.path.join(os.path.dirname(OUT), name), optimize=True)
    print(name)

# The balloons are tied to the succulent: its real leaves, cut from each
# scene, go ON TOP of the strings so they disappear into the plant.
PUB = os.path.join(ROOT, 'code', 'public')
LEAF_BOX = (0, 425, 152, 505)
x0, y0, x1, y1 = LEAF_BOX
day = np.asarray(Image.open(os.path.join(PUB, 'desk-scene-afternoon.webp')).convert('RGB')).astype(np.int32)[y0:y1, x0:x1]
lum = day.mean(2); sat = day.max(2) - day.min(2)
lm = ((lum < 150) | (sat > 70)).astype(np.uint8) * 255          # not the pale curtain
lm = Image.fromarray(lm).filter(ImageFilter.MedianFilter(3)).filter(ImageFilter.GaussianBlur(0.6))
for t in ('morning', 'afternoon', 'evening', 'night'):
    sc = Image.open(os.path.join(PUB, f'desk-scene-{t}.webp')).convert('RGB').crop(LEAF_BOX)
    sc.putalpha(lm)
    sc.save(os.path.join(os.path.dirname(OUT), f'succulent-{t}.png'), optimize=True)
print('succulent-<time>.png', LEAF_BOX)
