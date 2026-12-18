#!/usr/bin/python3
"""Fog seen THROUGH the sheer curtain, for the landing's fog weather:
code/public/glass/curtain-fog-<time>.webp (RGBA, scene px 0-330 x 0-420).

The curtain is inside the room, so fog must not whiten the fabric. Instead the
fabric below the ridge is rebuilt from the fabric above it (in front of plain
sky), following the leaning folds, as if the mountains / coast behind it were
fogged out. Strength follows the fog's vertical
profile (full on the skyline, fading lower down). Alpha = the curtain area
(left of the traced edge), feathered. The page fades it in for fog.

Usage: /usr/bin/python3 artifacts/make-curtain-fog.py
"""
import os
from PIL import Image
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'code', 'public', 'glass')
BOX = (0, 0, 330, 420)
CURTAIN = [(0, 310), (40, 302), (80, 295), (120, 288), (160, 279), (200, 268),
           (240, 257), (280, 246), (320, 234), (340, 228), (420, 205)]

def box_blur(a, rx, ry):
    for ax, k in ((0, ry), (1, rx)):
        c = np.cumsum(np.pad(a, [(k + 1, k) if i == ax else (0, 0) for i in range(a.ndim)], mode='edge'), axis=ax)
        a = (np.take(c, range(2 * k + 1, c.shape[ax]), axis=ax) - np.take(c, range(0, c.shape[ax] - 2 * k - 1), axis=ax)) / (2 * k + 1)
    return a

def sample_cols(a, xs):
    x0 = np.clip(np.floor(xs).astype(int), 0, a.shape[1] - 2)
    f = (xs - x0)[None, :, None]
    return a[:, x0] * (1 - f) + a[:, x0 + 1] * f

def main():
    os.makedirs(OUT, exist_ok=True)
    x0, y0, x1, y1 = BOX
    H, W = y1 - y0, x1 - x0
    ys = np.arange(H)[:, None]
    # fog strength by height (matches the haze: dense to the skyline, fading by ~y 340)
    f = np.interp(ys[:, 0], [0, 190, 220, 265, 340, 420], [1, 1, 0.75, 0.4, 0.15, 0.05])[:, None, None]
    edge = np.interp(ys[:, 0], *zip(*CURTAIN))[:, None]
    xs = np.arange(W)[None, :]
    alpha = np.clip((edge - 2 - xs) / 6, 0, 1)
    alpha[350:, 140:] = 0                     # the radio, in front of the curtain
    for t in ('morning', 'afternoon', 'evening', 'night'):
        a = np.asarray(Image.open(os.path.join(ROOT, 'code', 'public', f'desk-scene-{t}.webp')).convert('RGB').crop(BOX)).astype(np.float64)
        # blur mostly ALONG the weave (wide, barely vertical): the threads average
        # out but the ridge line stays sharp in `low`, so the lift erases it
        # 1) lift the soft background (seen through the weave) to the sky's
        #    brightness, per column; 2) replace the fine weave DETAIL below the
        #    ridge (which shows buildings / hillside through it) with the weave
        #    detail from above the ridge, shifted along the leaning folds.
        low = box_blur(box_blur(a, 16, 1), 16, 1)
        sky = np.percentile(low[40:135], 80, axis=0, keepdims=True)
        base = a + f * (sky - low) * (sky > low)
        hi = a - low
        DY = 80
        # the folds lean by different amounts across the curtain (nearly
        # vertical on the left, ~17 px per 80 rows near the edge): measure the
        # shift per 30 px column window by matching rows 15-35 to rows 95-115
        g = hi.mean(2)
        cs, ss = [], []
        for c0 in range(0, W - 30, 15):
            best = min(range(-4, 26), key=lambda k: np.abs(
                g[95:115, c0:c0 + 30] - g[15:35, min(max(c0 + k, 0), W - 30):min(max(c0 + k, 0), W - 30) + 30]).mean())
            cs.append(c0 + 15); ss.append(best)
        ss = np.array([np.median(ss[max(0, i - 1):i + 2]) for i in range(len(ss))])
        shift = np.interp(np.arange(W), cs, ss)
        if t == 'evening': print('fold shift by x:', [int(v) for v in ss])
        hnew = hi.copy()
        for y in range(105, H):
            sh = sample_cols(hnew[y - DY][None], np.clip(np.arange(W) + shift, 0, W - 1))[0]
            # ease in over 40 rows (a hard start shows, and repeats DY lower)
            w = f[y, 0, 0] * np.clip((y - 105) / 40, 0, 1) ** 2 * (3 - 2 * np.clip((y - 105) / 40, 0, 1))
            hnew[y] = w * sh + (1 - w) * hi[y]
        out = base - hi + hnew
        rgba = np.dstack([out.clip(0, 255), alpha * 255]).astype(np.uint8)
        p = os.path.join(OUT, f'curtain-fog-{t}.webp')
        Image.fromarray(rgba).save(p, 'webp', quality=88, method=6)
        print(t, os.path.getsize(p))

if __name__ == '__main__':
    main()
