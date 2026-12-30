#!/usr/bin/python3
"""The crowns of the tall palms lifted off their sky, one file per
time of day: code/public/palm-crowns-<time>.webp (full-scene size, transparent
everywhere else, so it takes the same background offsets as desk-palms); and
palm 3's two halves, palm3a-<time>.webp / palm3b-<time>.webp.

Robb, Dec 30 2026: the palms looked fuller in a storm. There the crown was
drawn by the photo itself (sky and all); in the other weathers only through
sky-plane/fronds-<time>.png, a hard key that lost the feathery tips and the thin
stems. This is a real matte: each pixel is split into sky + frond, so the wisps
stay, partly see-through, WITHOUT the sky's colour in them (no pale outlines).
Laid over the photo's own sky it gives the photo back.

Cut from the ORIGINALS (artifacts/background-<time>.png): in the served pictures
the wisps were lost at mid-day, evening and night when the clouds were painted out.

Usage: /usr/bin/python3 artifacts/make-palm-crowns.py [OUTDIR]
Rerun if an original changes.
"""
import os, sys
import numpy as np
from PIL import Image, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUB = os.path.join(ROOT, 'code', 'public')
OUT = sys.argv[1] if len(sys.argv) > 1 else PUB
W, H = 1670, 941
X0, X1, Y1 = 1030, 1480, 246      # the crowns' boxes (palm 3's, by the window post, ends y 243)
POST = (1381, 1432)               # the window post: neither sky nor frond
MONITOR = (1086, 122)             # left of / below this is the monitor: never part of a crown

def blur(a, s):
    r = int(3 * s) + 1
    k = np.exp(-0.5 * (np.arange(-r, r + 1) / s) ** 2); k /= k.sum()
    for ax in (0, 1):
        p = np.pad(a, [(r, r) if i == ax else (0, 0) for i in range(a.ndim)], mode='edge')
        a = np.apply_along_axis(lambda v: np.convolve(v, k, 'valid'), ax, p)
    return a

def spread(col, m, sizes):
    """Colour of the masked pixels carried to everywhere, nearest first."""
    out, have = np.zeros_like(col), np.zeros(m.shape)
    for s in sizes:
        w = blur(m, s); c = blur(col * m[..., None], s) / np.maximum(w, 1e-6)[..., None]
        t = np.clip(w / 0.06, 0, 1) * (1 - have)
        out += c * t[..., None]; have += t
    return out / np.maximum(have, 1e-6)[..., None]


LUM = np.array([.3, .59, .11])
yy, xx = np.mgrid[0:Y1, X0:X1]
OPEN = ~((xx < MONITOR[0] + 3) & (yy > MONITOR[1] - 3)) & ~((xx >= POST[0]) & (xx < POST[1])) & (yy > 1)

def matte(t):
    src = Image.open(os.path.join(ROOT, 'artifacts', f'background-{t}.png')).convert('RGB').crop((X0, 0, X1, Y1))
    I = np.asarray(src).astype(float)
    lum = lambda a: (a * LUM).sum(2)
    L = lum(I)
    # the picture with every dark thing narrower than ~13 px filled in: thin wisps go, clouds (broad) stay
    closed = lum(np.asarray(src.filter(ImageFilter.MaxFilter(13)).filter(ImageFilter.MinFilter(13))).astype(float))
    LN = np.where(OPEN, L, np.nan)
    row = np.nanpercentile(LN, 75, axis=1); dark = np.nanpercentile(LN, 4)
    span = np.maximum(row - dark, 12)[:, None]
    clear = OPEN & (closed - L < 0.09 * span) & (L > row[:, None] - 0.45 * span)
    # lit green leaves are nearly as bright as the sky: tell them by colour (green over blue, against the row's sky)
    gb = I[..., 1] - I[..., 2]
    sky_gb = np.array([np.median(gb[y][clear[y]]) if clear[y].sum() > 8 else 0 for y in range(Y1)])[:, None]
    if t != 'evening': clear &= np.abs(gb - sky_gb) < 0.12 * np.maximum(span, 40)
    B = spread(I, clear.astype(float), (1.5, 3, 7, 16, 40))
    d = np.sqrt(((I - B) ** 2).sum(2)) * OPEN; D = np.percentile(d[OPEN], 96)
    solid = OPEN & (d > 0.6 * D)
    F = spread(I, solid.astype(float), (1.2, 2.5, 6, 20))
    v = F - B
    a = ((I - B) * v).sum(2) / np.maximum((v ** 2).sum(2), 1)
    a = np.where(d > 0.45 * D, np.maximum(a, np.clip(d / (0.6 * D), 0, 1)), a)
    lo = {'morning': 0.10, 'afternoon': 0.12, 'evening': 0.16, 'night': 0.20}[t]    # the sky's own grain stays out
    a = np.clip((a - lo) / (0.9 - lo), 0, 1)
    a *= np.clip(blur(solid.astype(float), 5) / 0.05, 0, 1)                         # and anything not near a leaf
    C = np.where(a[..., None] > 0.02, (I - (1 - a[..., None]) * B) / np.maximum(a[..., None], 0.02), F)
    k = np.clip((a - 0.35) / 0.5, 0, 1)[..., None]
    C = np.clip(C * k + F * (1 - k), 0, 255)       # thin wisps: the colour of the frond they belong to
    return C, a * OPEN

def sample_cols(a, xs):
    x0 = np.clip(np.floor(xs).astype(int), 0, a.shape[1] - 2)
    f = (xs - x0)[None, :, None]
    return a[:, x0] * (1 - f) + a[:, x0 + 1] * f

def palm3(t, C, a):
    """Palm 3 stands behind the window post: each half has its own texture (palm3a / palm3b, 3x size, its layer's
    box in scene px) that runs on UNDER the post, the fronds beside it smoothly stretched over it (repeated pixels
    and a mirror both looked fake), so a swing never opens a gap or drags a copy of the frame. Fronds only, no sky."""
    ua = np.arange(1365, 1395.) ; u = (ua - 1365) / 30
    ub = np.arange(1394, 1449.) ; w = (1448 - ub) / 54     # (far under the post: a gust pulls 16 px and more of it out)
    for name, box, xs, src in (('palm3a', (1323, 98, 1395, 243), ua, 1365 + 30 * u - 15 * u * u),
                               ('palm3b', (1394, 89, 1466, 215), ub, 1448 - 16 * (1 - (1 - w) ** (54 / 16)))):
        x0, y0, x1, y1 = box
        pm = np.dstack([C * a[..., None], a * 255])[y0:y1, x0 - X0:x1 - X0].copy()       # (premultiplied: no fringe from the resize)
        if name == 'palm3a':     # the spiky tips of the top frond, half behind the post: torn off as streaks when it bent
            pm *= np.clip((np.arange(y0, y1) - 107) / 7, 0, 1)[:, None, None]
        if name == 'palm3b':
            pm[:111 - y0] = 0        # the tip of a frond whose stem is behind the post: in a gust it floated in the sky on its own
        pm[:, int(xs[0]) - x0:int(xs[-1]) + 1 - x0] = sample_cols(pm, src - x0)
        big = np.dstack([np.asarray(Image.fromarray(pm[..., i].astype(np.float32)).resize(((x1 - x0) * 3, (y1 - y0) * 3), Image.BICUBIC)) for i in range(4)])
        al = np.clip(big[..., 3:4], 0, 255)
        rgb = np.clip(big[..., :3] / np.maximum(al / 255, 1 / 255), 0, 255)
        p = os.path.join(OUT, f'{name}-{t}.webp')
        Image.fromarray(np.dstack([rgb, al]).round().astype(np.uint8)).save(p, 'webp', quality=90, method=6)
        print(name, t, os.path.getsize(p), 'bytes')

if __name__ == '__main__':
    for t in ('morning', 'afternoon', 'evening', 'night'):
        C, a = matte(t)
        palm3(t, C, a)
        out = np.zeros((H, W, 4), np.uint8)
        out[:Y1, X0:X1, :3] = C.round(); out[:Y1, X0:X1, 3] = (a * 255).round()
        p = os.path.join(OUT, f'palm-crowns-{t}.webp')
        Image.fromarray(out).save(p, 'webp', quality=90, method=6)
        print(t, os.path.getsize(p), 'bytes')
