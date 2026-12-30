#!/usr/bin/env python3
"""glass/curtain-storm-<time>.webp: the desk's sheer curtain in a storm (scene px 0..330 x 0..510, cut to the fabric).
The storm's grey layers lie over everything behind the window's mask, and that takes in the curtain; but the curtain is INSIDE
the room and keeps its own warm cream, only dimmer: the colour of the same curtain in the view to the left (Robb). So it is
drawn once more over those layers (weather.ts .curtain-true): the fabric from glass/curtain-fog-<time>.webp (the weave with the
ridge behind it taken out), folds softened (little light behind it now), in the left view's colour, TARGET, measured on screen
at the shared edge at three heights (artifacts/apartment/checks/curtain.cjs). Run with .venv-blender/bin/python."""
import os
import numpy as np
from PIL import Image, ImageFilter
P = os.path.dirname(os.path.abspath(__file__)) + '/../code/public/'
TARGET = {'morning': [(133, 130, 125), (132, 128, 124), (143, 138, 133)], 'afternoon': [(129, 123, 116), (130, 123, 116), (126, 119, 111)],
          'evening': [(114, 86, 57), (118, 90, 60), (112, 80, 50)], 'night': [(67, 47, 29), (73, 52, 32), (88, 61, 38)]}
def alpha(p):
    im = Image.open(P + p); im = im.split()[-1] if im.mode in ('RGBA', 'LA') else im.convert('L'); return np.asarray(im.resize((1670, 941))).astype(float)[:510, :330] / 255
wet, glass = alpha('glass/wet-afternoon.png'), alpha('glass/mask-afternoon.png'); print('wet', wet[100, 20:330:40].round(2), 'glass', glass[100, 20:330:40].round(2))
top = wet[60:160, 40:120].max(); cloth = np.clip(wet / top, 0, 1) * np.clip((.62 - glass) / .25, 0, 1)
# THE HEM, measured on the photograph (its steepest step, row by row) and drawn as one smooth line. The window's masks are 2-5 px
# off it, by different amounts above and below the ridge: a strip of sky was drawn as cloth, with a kink in it (Robb).
hem = np.polyval(np.polyfit([20, 60, 100, 140, 170, 200, 300], [306, 298, 290, 281, 274, 267, 236], 3), np.minimum(np.arange(510), 330))
full = np.where(np.arange(330)[None] > 200, np.maximum(cloth, cloth[:, 150:200].max(1, keepdims=True)), cloth); keep = np.arange(510)[:, None] < 330
cloth = np.where(keep, full * np.clip(hem[:, None] - np.arange(330)[None] + .3, 0, 1), cloth)
x = np.arange(330); cloth = cloth * (1 - .16 * np.clip((x - 60) / 200, 0, 1))[None]                       # a hint of the storm through the sheerer end
# (what else of the storm lies over it, or shows through: measured, and taken out)
FIX = {'morning': (1.015, 1.02, 1.035), 'afternoon': (1.075, 1.08, 1.085), 'evening': (1.185, 1.175, 1.13), 'night': (1.19, 1.15, 1.04)}
for t, tg in TARGET.items():
    tg = [tuple(v * f for v, f in zip(q, FIX[t])) for q in tg]
    a = np.asarray(Image.open(f'{P}desk-palms-{t}.webp').convert('RGB')).astype(float)[:510, :330].copy(); f = np.asarray(Image.open(f'{P}glass/curtain-fog-{t}.webp').convert('RGBA').resize((330, 420))).astype(float)
    m = f[..., 3:] / 255; a[:420] = a[:420] * (1 - m) + f[..., :3] * m; l = a @ [.3, .59, .11]
    big = np.asarray(Image.fromarray(l.clip(0, 255).astype('uint8')).filter(ImageFilter.GaussianBlur(26))).astype(float)
    seam = np.interp(np.arange(510), [50, 190, 330], [l[20:80, 4:30].mean(), l[160:220, 4:30].mean(), l[300:360, 4:30].mean()])[:, None]
    lum = np.clip(big / seam, .3, 3) ** .38 * np.clip((l + 4) / (big + 4), .4, 2) ** .8                  # broad light evened out, the weave kept
    lum /= np.interp(np.arange(510), [50, 190, 330], [lum[20:80, 4:30].mean(), lum[160:220, 4:30].mean(), lum[300:360, 4:30].mean()])[:, None]
    col = np.stack([np.interp(np.arange(510), [50, 190, 330], [q[c] for q in tg]) for c in range(3)], 1)[:, None] * lum[..., None]
    Image.fromarray(np.dstack([col, cloth * 255]).clip(0, 255).astype('uint8'), 'RGBA').save(f'{P}glass/curtain-storm-{t}.webp', 'webp', quality=90, method=6)
