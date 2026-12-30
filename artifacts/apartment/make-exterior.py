#!/usr/bin/env python3
"""The view west from the living room, one picture per time of day, put together from the desk scene's own window
   (sky, sea, palms), so the two rooms look out on the same sea. 1670 px = 90 degrees, horizon at row H.
   Run with .venv-blender/bin/python. -> renders/ext-<time>.png"""
import os
import numpy as np
from PIL import Image, ImageFilter
HERE = os.path.dirname(os.path.abspath(__file__)); PUB = HERE + '/../../code/public/'
W, UP, DOWN, HZ = 1670, 520, 300, 193      # rows above / below the horizon; HZ = the desk scene's horizon row
os.makedirs(HERE + '/renders', exist_ok=True)
load = lambda p: np.asarray(Image.open(PUB + p).convert('RGB')).astype(float)
def lay(dst, piece, x, ramp=46):
    """Lay a strip at x over what is there, its left edge dissolved in."""
    h, w, _ = piece.shape; a = np.ones(w)
    if x > 0: a[:ramp] = np.linspace(0, 1, ramp)
    x1 = min(W, x + w); w = x1 - x
    if w > 0: dst[:h, x:x1] = dst[:h, x:x1] * (1 - a[None, :w, None]) + piece[:, :w] * a[None, :w, None]
for t in ('morning', 'afternoon', 'evening', 'night'):
    clean, palms = load(f'desk-scene-{t}.webp'), load(f'desk-palms-{t}.webp')
    out = np.zeros((UP + DOWN, W, 3))
    # the sky: this scene's colours down the open right window, carried up at the rate they change
    col = clean[2:HZ, 1440:1500].mean(1); slope = (col[0] - col[60]) / 60 * .5
    up = np.array([col[0] + slope * i * np.exp(-i / 260) for i in range(UP - HZ + 2, 0, -1)])
    sky = np.clip(np.vstack([up, col]), 0, 255)
    out[:UP] = sky[-UP:, None]
    if t == 'evening':                      # the low sun, off to the right (north-west)
        yy, xx = np.mgrid[0:UP, 0:W]; g = np.exp(-(((xx - 1390) / 330) ** 2 + ((yy - UP + 30) / 190) ** 2))[..., None]
        out[:UP] = 255 - (255 - out[:UP]) * (1 - g * np.array([.75, .5, .28]))
    # sea and shore: strips of the desk's own windows
    A, B = slice(1092, 1376), slice(1432, 1500); lo = 436
    sea = clean[HZ:lo]; plain = np.concatenate([sea[:, 1432:1668]], 1); wood = sea[:, A]
    low = np.zeros((DOWN, W, 3)); x = 0; k = 0
    seq = [wood[:, ::-1], plain, palms[HZ:lo, A], plain[:, ::-1], wood, plain, wood[:, ::-1], plain]
    at = []
    for p in seq:
        if x >= W: break
        lay(low, p, max(0, x)); at.append(x); x += p.shape[1] - 46
    h = lo - HZ; low[h:] = low[h - 60:h][::-1][:DOWN - h]
    out[UP:] = low
    # the two tall palms stand up against the sky in the third strip
    px = at[2]; src = palms[0:HZ, A]; ref = clean[0:HZ, A]
    a = np.clip((np.abs(src - ref).max(2) - 14) / 40, 0, 1)[..., None]
    out[UP - HZ:UP, px:px + src.shape[1]] = out[UP - HZ:UP, px:px + src.shape[1]] * (1 - a) + src * a
    Image.fromarray(np.clip(out, 0, 255).astype('uint8')).save(f'{HERE}/renders/ext-{t}.png')
