#!/usr/bin/env python3
"""views/living-e-<t>.png put together from kitchen/: base-<t> (with the sink and stove), stools-<t> (turned round, Robb), and the island's own top from
before-stove-<t> where the stove's front hung over it. And the doors in the hall: the front door had a white line round it (daylight painted into its
gap), the other two a white edge: wood, all of it. Then finish.py living-e, make-dull.py living-e, make-flash.py finish."""
import os
import numpy as np
from PIL import Image
H = os.path.dirname(os.path.abspath(__file__)); op = lambda n: np.asarray(Image.open(f'{H}/kitchen/{n}.png').convert('RGB').resize((1536, 1024), Image.LANCZOS)).astype(float); yy, xx = np.mgrid[:1024, :1536]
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
    Image.fromarray(a.clip(0, 255).astype('uint8')).save(f'{H}/views/living-e-{t}.png')
