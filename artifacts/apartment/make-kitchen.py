#!/usr/bin/env python3
"""views/living-e-<t>.png put together from kitchen/: base-<t> (with the sink and stove), stools-<t> (turned round, Robb), and the island's own top from
before-stove-<t> where the stove's front hung over it. And the doors in the hall: the front door had a white line round it (daylight painted into its
gap), the other two a white edge: wood, all of it. Then finish.py living-e, make-dull.py living-e, make-flash.py finish."""
import os
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd
H = os.path.dirname(os.path.abspath(__file__)); op = lambda n: np.asarray(Image.open(f'{H}/kitchen/{n}.png').convert('RGB').resize((1536, 1024), Image.LANCZOS)).astype(float); yy, xx = np.mgrid[:1024, :1536]
BOWL, UP = 12, 3           # how far right of where the pictures have it the wooden bowl stands (Robb); make-trees.py puts the ornaments in it there
def move_bowl(a):
    """The same few pixels at every hour: lifted off with its soft shadow, what is behind it made good (drawers from just above, stone from both sides)."""
    pts = [(492.5, 535), (497, 532.5), (508, 530.8), (524, 529.6), (540, 529), (556, 529.6), (570, 531), (580, 532.6), (584.5, 534.5), (582.5, 541), (577, 549.5), (569, 555.5), (560, 559), (548, 561), (530, 561), (514, 558.5), (503, 552.5), (496, 544)]
    m = Image.new('L', (1536 * 4, 200)); ImageDraw.Draw(m).polygon([(x * 4, (y - 521) * 4) for x, y in pts], fill=255); m = np.asarray(m.resize((1536, 50), Image.LANCZOS)).astype(float)[..., None] / 255
    z = a[521:571].copy(); clean = z.copy(); x0, x1 = 484, 594; u = np.linspace(0, 1, x1 - x0)[None, :, None]
    l, r = np.median(z[:, x0 - 8:x0], 1)[:, None], np.median(z[:, x1:x1 + 8], 1)[:, None]                                        # each row, left and right of it
    l[8:15], r[8:15] = l[7:8] * .5 + l[15:16] * .5, r[7:8] * .5 + r[15:16] * .5                                                  # (not the drawers' brass handles)
    row = l * (1 - u) + r * u; above = z[3:8, x0:x1].mean(0, keepdims=True); joints = above / np.maximum(nd.gaussian_filter(above, (0, 12, 0)), 1); grain = np.random.default_rng(8).normal(0, .8, (50, x1 - x0, 1))
    fill = row.copy(); fill[:22] *= joints.clip(.6, 1.3); fill += nd.gaussian_filter(grain, (.6, .6, 0)) * 1.4; clean[8:, x0:x1] = fill[8:]
    e = np.clip(np.minimum(np.arange(x1 - x0), np.arange(x1 - x0)[::-1]) / 8, 0, 1)[None, :, None]; clean[8:, x0:x1] = z[8:, x0:x1] * (1 - e) + clean[8:, x0:x1] * e; clean[8:10] = clean[8:10] * .5 + z[8:10] * .5 * (1 - m[8:10]) + clean[8:10] * .5 * m[8:10]
    shade = np.ones_like(z); shade[22:, x0:x1] = (z[22:, x0:x1] / np.maximum(clean[22:, x0:x1], 1)).clip(.3, 1.15); shade = shade * (1 - m) + m; shade = nd.gaussian_filter(shade, (.6, .8, 0))
    sh = lambda q: np.roll(np.roll(q, BOWL, 1), -UP, 0); a[521:571] = (clean * sh(shade)) * (1 - sh(m)) + sh(z) * sh(m); return a
SHIFT = {'afternoon': {'bottles': (-7, 0), 'stool4': (3, 0)}, 'evening': {'bottles': (-5, 0), 'tap': (4, 0)}, 'night': {'bottles': (-8, 0), 'stool4': (3, 0)}}      # where the hour's picture had them, against the morning's (px)
PART = {'bottles': (376, 452, 452, 519), 'tap': (474, 540, 445, 513), 'stool4': (672, 822, 578, 700)}
MASTER = None
def one_kitchen(a, t):
    """ONE KITCHEN AT EVERY HOUR (Robb: "don't move shit around from hour to hour"): the image model had the bottles 5-8 px and the tap 4 px elsewhere at other
    hours, and the sink white by day, dark at night. The morning's shapes for all; the hour gives only its light: a guided filter, each small patch of the
    morning's picture turned (contrast and brightness, per colour) to what the hour's shows there."""
    global MASTER
    if t == 'morning': MASTER = a.copy(); return a
    M = MASTER; I = a.copy(); Y0, Y1, X0, X1 = 380, 716, 170, 866
    for n, (dx, dy) in SHIFT[t].items():
        x0, x1, y0, y1 = PART[n]; w = (np.clip(np.minimum(xx - x0, x1 - xx) / 5, 0, 1) * np.clip(np.minimum(yy - y0, y1 - yy) / 4, 0, 1))[..., None]; I = I * (1 - w) + nd.shift(a, (-dy, -dx, 0), order=1, mode='nearest') * w
    w = (np.clip(np.minimum(xx - 444, 566 - xx) / 8, 0, 1) * np.clip(np.minimum(yy - 503, 520 - yy) / 2, 0, 1))[..., None]; stone = np.median(a[507:517, 570:600] / np.maximum(M[507:517, 570:600], 1), (0, 1)); I = I * (1 - w) + M * stone * w        # (the sink)
    g, h = (M @ np.array([.3, .59, .11]))[Y0:Y1, X0:X1], None; r = 9; U = lambda z: nd.uniform_filter(z, 2 * r + 1); mg = U(g); v = U(g * g) - mg ** 2; out = np.empty((Y1 - Y0, X1 - X0, 3))
    for c in range(3):
        m, i = M[Y0:Y1, X0:X1, c], I[Y0:Y1, X0:X1, c]; mm, mi = U(m), U(i); k = (U(m * i) - mm * mi) / (U(m * m) - mm ** 2 + 6); k = np.maximum(k, .35 * mi / np.maximum(mm, 1)); out[..., c] = U(k) * m + U(mi - k * mm)
    big = a.copy(); big[Y0:Y1, X0:X1] = out
    # the bottles, the tap, the sink, the board: the morning's own pixels in the light that lies on the tiles and the stone round them (they have no light of their own)
    L3 = np.array([.3, .59, .11]); lm, la = M @ L3, a @ L3; q = la / np.maximum(lm, 1); clean = (lm > 135) & (xx > 368) & (xx < 742) & (yy > 415) & (yy < 519); med = np.median(q[clean]); clean &= (q > med * .72) & (q < med * 1.5); wt = nd.gaussian_filter(clean.astype(float), 11) + 1e-4
    light = np.dstack([nd.gaussian_filter(np.where(clean, a[..., c] / np.maximum(M[..., c], 1), 0), 11) / wt for c in range(3)])
    for x0, x1, y0, y1 in ((376, 456, 452, 520), (440, 634, 444, 520)): w = (np.clip(np.minimum(xx - x0, x1 - xx) / 6, 0, 1) * np.clip(np.minimum(yy - y0, y1 - yy) / 2, 0, 1))[..., None]; big = big * (1 - w) + M * light * w
    # over the back counter and its wall, the shelves' things, and the stools; the island's own top and the side walls keep the hour's picture
    zone = np.maximum(np.clip(np.minimum(xx - 366, 742 - xx) / 5, 0, 1) * np.clip(np.minimum((yy - 398) / 2, (549 - yy) / 4), 0, 1), np.clip(np.minimum(xx - 200, 826 - xx) / 5, 0, 1) * np.clip(np.minimum(yy - 583, 688 - yy) / 2, 0, 1))[..., None]
    return a * (1 - zone) + big.clip(0, 255) * zone
for t in ('morning', 'afternoon', 'evening', 'night'):
    a, s, b = op('base-' + t), op('stools-' + t), op('before-stove-' + t)
    sofa = np.interp(np.arange(1536), [190, 210, 240, 300, 400, 700, 830], [712, 708, 702.5, 696, 691.5, 690.5, 691.5])[None]
    m = (np.clip((xx - 196) / 6, 0, 1) * np.clip((824 - xx) / 5, 0, 1) * np.clip((yy - 582) / 2, 0, 1) * np.clip((sofa - yy) / 2, 0, 1))[..., None]; a = a * (1 - m) + s * m
    m = (np.clip((xx - 614) / 5, 0, 1) * np.clip((734 - xx) / 5, 0, 1) * np.clip(yy - 541.6, 0, 1) * np.clip((556 - yy) / 5, 0, 1))[..., None]; k = a[553:557, 620:728].mean((0, 1)) / b[553:557, 620:728].mean((0, 1)); a = a * (1 - m) + (b * k).clip(0, 255) * m
    # the front door's gap: dark, as the night's picture has it
    z = a.copy(); wood = a[340:612, 1030:1035].mean(1); gap = np.interp(np.arange(1024), np.arange(340, 612), wood[:, 1])[:, None, None] * (wood.mean(0) / wood[:, 1].mean())[None, None] * .5
    line = np.maximum.reduce([np.clip(3.6 - np.abs(xx - 1039.2), 0, 1) * (yy > 331) * (yy < 624), np.clip(3.4 - np.abs(yy - 334.2), 0, 1) * (xx > 1003) * (xx < 1043), np.clip(3.6 - np.abs(yy - 620.6), 0, 1) * (xx > 1003) * (xx < 1043)])[..., None]
    a = np.where(line > 0, np.minimum(a, a * (1 - line) + gap * line), a)
    for x0, x1, y0, y1, c0, c1 in ((1081, 1087, 324, 634, 1089, 1094), (1162.5, 1171, 292, 682, 1156, 1161)):      # the pale edge of each leaf, turned to the wood beside it (its own light and shade kept)
        m = np.clip(np.minimum(xx - x0, x1 - xx) + .5, 0, 1) * (yy > y0) * (yy < y1); on = m > .6; w = a[330:600, int(c0):int(c1)].mean((0, 1)); L = a @ [.3, .59, .11]; pale = np.median(L[on]); new = w[None, None] * (L / pale)[..., None].clip(.3, 1.25) * 1.12
        a = np.where((m > 0)[..., None], np.minimum(a, a * (1 - m[..., None]) + new * m[..., None]), a)
    a = one_kitchen(a, t)
    a = move_bowl(a)
    Image.fromarray(a.clip(0, 255).astype('uint8')).save(f'{H}/views/living-e-{t}.png')
