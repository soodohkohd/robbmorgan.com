"""The desk's OWN wood on the desk ends in the office's side views (Robb: theirs looked newer and finer).

The office camera is the desk photo's (make-rooms.py), so where every pixel of the photo lies on the desk top is known:
835 px = 45 degrees, horizon at row 193, the eye 1.56 ft above the wood. The bare patch between the paper and the phone is
laid flat, grown into a sheet by image quilting (the same cuts at every time of day, so the grain stands still when the
light changes), and put on the side views' desk top and sill in their perspective. Only the GRAIN and the wood's colour are
replaced; the light lying on the picture's desk stays."""
import functools
import numpy as np
from PIL import Image
import os
PUB = os.path.dirname(os.path.abspath(__file__)) + '/../../code/public/'
F, EYE, PPF = 835, 1.56, 420
PATCH = (-.43, .37, 1.77, 2.52)              # feet: left, right of the eye; near, far
END, NEAR, FAR, SILL = 3.0, 1.30, 4.24, 3.25   # the desk's end, its front and back edge, the sill's front edge (feet from the eye)

def bil(a, x, y):
    x = x.clip(0, a.shape[1] - 1.001); y = y.clip(0, a.shape[0] - 1.001); i, j = x.astype(int), y.astype(int); u, v = (x - i)[..., None], (y - j)[..., None]
    return (a[j, i] * (1 - u) + a[j, i + 1] * u) * (1 - v) + (a[j + 1, i] * (1 - u) + a[j + 1, i + 1] * u) * v
def blur(a, s):
    """Gaussian, edges held."""
    r = int(s * 3); k = np.exp(-.5 * (np.arange(-r, r + 1) / s) ** 2); k /= k.sum()
    for ax in (0, 1):
        p = [(0, 0)] * a.ndim; p[ax] = (r, r); b = np.pad(a, p, 'edge'); n = b.shape[ax]; m = n + len(k) - 1
        shape = [1] * a.ndim; shape[ax] = -1
        c = np.fft.irfft(np.fft.rfft(b, m, ax) * np.fft.rfft(k, m).reshape(shape), m, ax); a = np.take(c, range(2 * r, 2 * r + a.shape[ax]), ax)
    return a
def photo(t): return np.asarray(Image.open(f'{PUB}desk-palms-{t}.webp').convert('RGB')).astype(float)
def patch(t):
    x, z = np.meshgrid(np.arange(PATCH[0], PATCH[1], 1 / PPF), np.arange(PATCH[2], PATCH[3], 1 / PPF)); s = bil(photo(t), F + F * x / z, 193 + F * EYE / z)
    return s
@functools.lru_cache(None)
def cuts(h, w, B=150, O=46):
    """Where every block of the sheet comes from, and its cut against its neighbours: worked out once, on the mid-day wood."""
    g = patch('afternoon').mean(2); g = np.log(g + 4); g -= blur(g, 45); rng = np.random.default_rng(5); step = B - O; out = np.zeros((h + B, w + B)); plan = []
    def seam(e):                                    # the cheapest way down a strip of differences
        c = e.copy()
        for i in range(1, len(c)): p = np.pad(c[i - 1], 1, constant_values=1e9); c[i] += np.minimum(np.minimum(p[:-2], p[1:-1]), p[2:])
        j = int(c[-1].argmin()); m = np.zeros_like(e)
        for i in range(len(c) - 1, -1, -1):
            m[i, j:] = 1
            if i: lo = max(0, j - 1); j = lo + int(c[i - 1][lo:j + 2].argmin())
        return m
    for y in range(0, h, step):
        for x in range(0, w, step):
            best = None
            for _ in range(260):
                sy, sx = rng.integers(0, g.shape[0] - B), rng.integers(0, g.shape[1] - B); q = g[sy:sy + B, sx:sx + B]; d = (q - out[y:y + B, x:x + B]) ** 2
                e = (d[:, :O].sum() if x else 0) + (d[:O].sum() if y else 0) + rng.random() * 1e-3
                if best is None or e < best[0]: best = (e, sy, sx)
            _, sy, sx = best; q = g[sy:sy + B, sx:sx + B]; d = (q - out[y:y + B, x:x + B]) ** 2; m = np.ones((B, B))
            if x: m[:, :O] *= seam(d[:, :O])
            if y: m[:O] *= seam(d[:O].T).T
            m = np.minimum(m, 1); sm = blur(m, 1.6) if m.min() < 1 else m
            out[y:y + B, x:x + B] = out[y:y + B, x:x + B] * (1 - sm) + q * sm; plan.append((y, x, sy, sx, sm))
    return plan
@functools.lru_cache(None)
def sheet(t, along=7.6, across=3.0):
    """Grain only: 1 = as bright as the wood round it. Grain runs along the columns' axis (x)."""
    s = patch(t); l = s @ [.3, .59, .11]; l = l + .7 * (l - blur(l, 1.1)); l = ((l + 3) / (blur(l, 45) + 3)).clip(.3, 2.2) ** 1.05      # (brightness only: the dark wood's colour noise is not grain)
    s = np.repeat(l[..., None], 3, 2) ** np.array([.94, 1.0, 1.08])                                   # dark streaks a little browner
    h, w = int(across * PPF), int(along * PPF); half = w // 2 + 200; B = 150; o = np.ones((h + B, half + B, 3))
    for y, x, sy, sx, m in cuts(h, half): o[y:y + B, x:x + B] = o[y:y + B, x:x + B] * (1 - m[..., None]) + s[sy:sy + B, sx:sx + B] * m[..., None]
    return o[:h, :half]
def lay(a, v, t):
    """a: the 1536 x 1024 picture of office-s / office-n (float), changed in place."""
    if v not in ('office-s', 'office-n'): return
    H, W = a.shape[:2]; k = 1670 / W; q = 3; hz = 365; r0 = int(530 / k); left = v == 'office-n'
    yy, xx = np.mgrid[r0 * q:H * q, 0:W * q]; px, py = (xx + .5) / q * k, (yy + .5) / q * k
    A = F * EYE / (py - hz); O = (F - px if left else px - F) * A / F                                  # feet: ahead (along the desk), to the photo's side (across it)
    pxa = A * A / (F * EYE) * k; pxo = A / F * k                                                        # one picture pixel in feet, for soft edges
    ed = lambda d, p: np.clip(d / p + .5, 0, 1)
    m = ed(END - .035 - A, pxa * 2) * ed(O - NEAR - .035, pxo * 2) * (O < FAR)
    if left: m = np.maximum(m, ed(A - END - .06, pxa * 2) * ed(7.35 - A, pxa * 2) * ed(O - SILL - .03, pxo * 2) * ed(FAR - .03 - O, pxo * 2))
    T = sheet(t); half = T.shape[1] / PPF
    al = np.where(A < half - .1, A, A - 3.3); g = bil(T, (al if left else (al + .9) % (half - .1)) * PPF, ((O - NEAR) % (T.shape[0] / PPF - .01)) * PPF)
    dn = lambda z: z.reshape(H - r0, q, W, q, -1).mean((1, 3))
    g = dn(g); m = dn(m[..., None]); reg = a[r0:]
    if left:                                          # the plant's leaves hang over the sill: green, or much brighter than wood is there
        R, Gn, B = reg[..., 0], reg[..., 1], reg[..., 2]; leaf = np.clip((Gn - np.maximum(R * .93, B * 1.12)) / 6, 0, 1); far = dn(((A > END + .3) & (px > 250))[..., None].astype(float))[..., 0]
        m = m * (1 - np.clip(blur((leaf * far)[..., None], 2) * 3, 0, 1))
    n = np.clip(blur(m, 13), 1e-3, None); low = blur(reg * m, 13) / n                                  # the light on the wood, its old grain gone
    # the wood's own tone: from the photo's bare wood, beside the edge they share and in the open patch
    L = np.array([.3, .59, .11]); ph = photo(t); own = (ph[700:930, 2:30] if not left else ph[640:690, 1600:1665]).reshape(-1, 3).mean(0) * .3 + patch(t).reshape(-1, 3).mean(0) * .7
    side = slice(0, 160) if left else slice(-160, None); y0 = int(820 / k) - r0; e = m[y0:, side]; mine = (low[y0:, side] * e).sum((0, 1)) / max(e.sum(), 1)
    tone = np.clip((own @ L + 4) / (mine @ L + 4), .3, 1.4); ll = (low @ L)[..., None]; kh = 0 if t == 'morning' else .22; hue = kh * low / (ll + 1) + (1 - kh) * own / (own @ L); hue = hue ** 1.18
    mid = mine @ L; ll = mid * (np.maximum(ll, .5) / mid) ** .75                                                       # (the photo's wood is dull with age: less sheen)
    new = ll * (1 + (tone - 1)) * hue * g
    # Then the LIGHT, taken from the photo at the edge the two share (Robb: each side as bright as that side of the desk).
    # At the edge a line on the desk `o` feet from its front is in photo row 193 + F * EYE / o; the ratio found there goes
    # with that line along the whole desk, so the shade runs on from the photo instead of stopping at the corner.
    new = np.nan_to_num(new); rows = np.arange(646, 936); strip = (ph[:, 2:26] if not left else ph[:, 1657:1668]).mean(1)[rows]
    mine = np.stack([np.interp((rows + 172) / k - r0, np.arange(H - r0), (new[:, 2:26] if left else new[:, -26:-2]).mean(1)[:, c]) for c in range(3)], 1)
    ease = lambda z: blur(np.repeat(z[:, None], 2, 1), 22)[:, 0] if z.ndim == 1 else np.stack([blur(np.repeat(z[:, c][:, None], 2, 1), 22)[:, 0] for c in range(z.shape[1])], 1)
    lum = (ease(strip) @ L + 1) / (ease(mine) @ L + 1); hue = ease(strip) / (ease(strip) @ L)[:, None]
    print(f'  {v} {t}: desk at the shared edge x{lum.min():.2f} .. x{lum.max():.2f}, mean {lum.mean():.2f}')
    o = dn(O[..., None])[..., 0]; row = 193 + F * EYE / np.maximum(o, .5); G = np.interp(row, rows, lum)[..., None]
    # On the left the photo's desk lies in even shade: so does all of this end. On the right its last inches are GLARE from the
    # window: bright where the two meet, gone a hand's breadth on, and what stays is a little brighter wood (all of it at the
    # edge's brightness was a yellow slab). Brightness only; the colour leans to the photo's as far as the glare reaches.
    x = np.arange(W)[None, :, None] * k; near = np.clip(1 - x / 330, 0, 1); near = near * near * (3 - 2 * near)
    if left: G = np.maximum(G, 1) ** (.30 + .62 * near)
    was = (new @ L)[..., None]; H3 = np.stack([np.interp(row, rows, hue[:, c]) for c in range(3)], -1); own_hue = new / np.maximum(was, 1); mix = .75 * near if left else .5
    new = was * G * (own_hue * (1 - mix) + H3 * mix)
    top = np.maximum(new.max(-1, keepdims=True), 1); new = new * np.where(top > 215, (215 + (top - 215) * .4) / top, 1)
    if left:                                          # and exactly the photo's, colour included, right at the edge
        got = np.stack([np.interp((rows + 172) / k - r0, np.arange(H - r0), new[:, 2:24].mean(1)[:, c]) for c in range(3)], 1)
        fix = np.stack([ease(strip[:, c]) / np.maximum(ease(got[:, c]), 1) for c in range(3)], 1); c3 = np.stack([np.interp(row, rows, fix[:, c]) for c in range(3)], -1)
        fall = np.clip(1 - (x - 24 * k) / 260, 0, 1); new = np.minimum(new * (1 + (c3 - 1) * fall * fall * (3 - 2 * fall)), 252)
    reg[:] = reg * (1 - m) + new * m
