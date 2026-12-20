#!/usr/bin/python3
"""Storm cloud layers for the weather component (storm only).

Two seamless, horizontally TILEABLE textures of dark, layered cloud: grey
with soft alpha (heavy bellies, thinner gaps), stretched sideways like a
low stratus deck. The weather component drifts them left -> right across
the sky inside a multiply layer, so they darken the sky far more than the
already-dark palms in front of it.

Tried and REJECTED (Robb: "it was better the other way"): an opaque deck of
distinct, hard-edged cloud cells with billowed bellies and scud fragments
under it. Procedural cells read as blotches, not cloud; the soft layered
deck below is the one to keep unless a real photo is used instead.

Output: code/public/glass/storm-clouds-1.webp, storm-clouds-2.webp
Run with /usr/bin/python3 (Pillow + numpy).
"""
import numpy as np
from PIL import Image

W, H = 1670, 260
OUT = 'code/public/glass/storm-clouds-%d.webp'


def periodic_noise(rng, w, h, cx, cy):
    """Value noise on a cx-by-cy grid, wrapping in x (so the tile repeats)."""
    g = rng.random((cy + 1, cx))
    g = np.concatenate([g, g[:, :1]], axis=1)             # wrap the last column onto the first
    xs = np.linspace(0, cx, w, endpoint=False)
    ys = np.linspace(0, cy, h, endpoint=False)
    x0, y0 = xs.astype(int), ys.astype(int)
    fx, fy = xs - x0, ys - y0
    fx, fy = fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)
    a = g[y0][:, x0]; b = g[y0][:, x0 + 1]; c = g[y0 + 1][:, x0]; d = g[y0 + 1][:, x0 + 1]
    top = a + (b - a) * fx[None, :]
    bot = c + (d - c) * fx[None, :]
    return top + (bot - top) * fy[:, None]


def layer(seed, cover):
    rng = np.random.default_rng(seed)
    n = np.zeros((H, W)); amp = 1.0; tot = 0.0
    for cx, cy in [(3, 2), (6, 4), (12, 7), (24, 13), (48, 24)]:     # wide cells: layered, not puffy
        n += amp * periodic_noise(rng, W, H, cx, cy); tot += amp; amp *= 0.55
    n /= tot
    n = (n - n.min()) / (n.max() - n.min())
    alpha = np.clip((n - (1 - cover)) * 2.6 + 0.5, 0, 1)             # heavy bellies, thinner gaps
    alpha = 0.12 + 0.86 * alpha                                      # never clear: it's overcast
    shade = 0.75 + 0.25 * (1 - n)                                    # the thick parts a little darker
    rgba = np.zeros((H, W, 4), np.uint8)
    # multiplied onto the sky: ~half as bright in the bellies
    rgba[..., 0] = 118 * shade; rgba[..., 1] = 122 * shade; rgba[..., 2] = 132 * shade
    rgba[..., 3] = alpha * 255
    return Image.fromarray(rgba)


for i, (seed, cover) in enumerate([(7, 0.6), (23, 0.5)], 1):
    im = layer(seed, cover)
    im.save(OUT % i, 'webp', quality=82, method=6)
    a = np.asarray(im)[..., 3]
    print(OUT % i, im.size, 'alpha', a.min(), a.max(), 'seam diff', int(np.abs(a[:, 0].astype(int) - a[:, -1]).max()))
