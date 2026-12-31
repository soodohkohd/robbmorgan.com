#!/usr/bin/env python3
"""rooms/novels-glow.webp: a lamp behind the two novels on the bookcase (Robb: "a 5-second slow glow from behind my books"), shown when the books on
the desk turn the visitor round to them (rooms.ts `glow`). Light only, on black, screened on: it falls on the case's back, on the sides
of the books that face it, along the boards; a spine turned to us gets hardly any, the covers none. One for every hour (they stand in one place)."""
import os, numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter as G
H = os.path.dirname(os.path.abspath(__file__)); R = H + '/../../code/public/rooms/'
a = np.asarray(Image.open(R + 'office-e-afternoon.webp').convert('RGB')).astype(float); yy, xx = np.mgrid[:1024, :1536]; X = lambda v: 540 + v / 2.6415; Y = lambda v: 130 + v / 2.6415      # (measured in an enlargement)
rect = lambda x0, x1, y0, y1, s=.8: np.clip(np.minimum(np.minimum(X(x1) - xx, xx - X(x0)), np.minimum(Y(y1) - yy, yy - Y(y0))) / s + .5, 0, 1)
BOOKS = ((252, 463, 78, 398), (888, 1101, 78, 398)); CASES = ((42, 668, 46, 400), (700, 1320, 46, 400))
SPINES = ((58, 80, 78), (80, 107, 136), (111, 137, 98), (141, 186, 95), (187, 208, 125), (510, 526, 128), (528, 551, 89), (554, 579, 112), (583, 608, 151), (613, 660, 116), (710, 763, 142), (765, 789, 150), (795, 814, 156), (817, 855, 80), (1150, 1185, 80), (1188, 1220, 122), (1223, 1257, 104), (1260, 1302, 111))
front = np.max([rect(x0, x1, y, 398) for x0, x1, y in SPINES], 0); cover = np.max([rect(*b) for b in BOOKS], 0); light = np.zeros((1024, 1536))
for (x0, x1, y0, y1), c in zip(BOOKS, CASES):
    d = np.hypot(np.maximum(np.maximum(X(x0) - xx, xx - X(x1)), 0), np.maximum(np.maximum(Y(y0) - yy, yy - Y(y1)), 0))
    light += (.95 * np.exp(-d / 7) + .55 * np.exp(-d / 30)) * rect(*c, 1.2)
lum = a @ [.3, .59, .11]; own = np.clip((lum + 22) / (G(lum, 12) + 26), .55, 1.5)            # (the wood's own grain shows in it)
light *= own * (1 - .86 * front) * (1 - cover)
z = light[..., None] * np.array([255, 172, 82]) + (np.clip(light - .75, 0, 1) * 1.1)[..., None] * np.array([40, 70, 90])
z = z + np.dstack([G(z[..., k], 9) for k in range(3)]) * .22 * (1 - .75 * cover)[..., None]   # (and a breath of it in the air)
z = z.clip(0, 255) * (np.abs(xx - 798) < 330)[..., None]; Image.fromarray(z.astype('uint8')).save(R + 'novels-glow.webp', 'webp', quality=84, method=6); print(os.path.getsize(R + 'novels-glow.webp') // 1024, 'KB')
