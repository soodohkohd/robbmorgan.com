#!/usr/bin/env python3
"""The palm and the big eucalyptus outside the music room's window, on their own so that they can move (Robb: "shouldn't the palm (left) and
the tree (right) have movement?"). The room's picture gets the hillside WITHOUT them (music/hill-bare-<time>.png, prompts/hill-bare.sh),
and rooms/hill-trees.ts bends the two trees over it: their own pixels of that hour, cut out by what differs between the two pictures.
  bare(a, t)                     used by music-views.py: the picture's two outer panes with the trees gone
  hill_trees.py                  after finish.py music-s: code/public/rooms/hill-trees-<time>.webp (the palm's box, then the tree's, twice as large)
"""
import os, numpy as np
from PIL import Image
from scipy import ndimage as nd
H = os.path.dirname(os.path.abspath(__file__)); P = H + '/../../code/public/rooms/'; T = ('morning', 'afternoon', 'evening', 'night'); G = nd.gaussian_filter
op = lambda f: np.asarray(Image.open(f).convert('RGB').resize((1536, 1024), Image.LANCZOS)).astype(float)
glass = lambda: np.asarray(Image.open(P + 'music-s-mask.png').getchannel('A')) / 255.
yy, xx = np.mgrid[:1024, :1536]
PANES = ((470, 668), (876, 1078))
PALM, TREE = (488, 200, 88, 172), (898, 226, 152, 148)          # x, y, w, h: ROOM for them to move in (hill-trees.ts has the same)
_W = {}
def coast(b, t):
    """The sea's horizon and the headland behind the right pane stood up to 7 px elsewhere from hour to hour: the afternoon's line for all, in the hour's colours."""
    prof = lambda z: nd.gaussian_filter1d(np.median(z[:330, 1040:1062], 1), .6, axis=0); hor = lambda p: 262 + int(np.abs(np.diff(p[262:300], axis=0)).sum(1).argmax())
    if not _W:
        r = op(f'{H}/music/hill-bare-afternoon.png'); p = prof(r); h = hor(p); d = np.abs(r[:330] - p[:, None]).max(2); box = (xx[:330] >= 868) & (xx[:330] < 1086) & (yy[:330] < 312)
        low = r[:330].mean(2); head = box & (yy[:330] > 262) & (yy[:330] <= h) & (d > 14) & (r[:330, :, 2] > r[:330, :, 1] + 6)              # the blue headland, over the horizon
        clear = box & ((d < 16) | head | (yy[:330] < 250)); lab, n = nd.label(clear); clear = lab == lab[150, 1050]; clear = nd.binary_closing(clear, iterations=1) & box
        _W.update(h=h, clear=G(nd.binary_erosion(clear, iterations=1).astype(float), .7), head=G(head.astype(float), .6))
        assert .1 < clear.sum() / box.sum() < .95, clear.sum() / box.sum()
    p = prof(b); h, k = _W['h'], hor(p); y = np.arange(330.); w = np.where(y > h, 1, np.clip(1 - (h - y) / 60, 0, 1)); q = np.stack([np.interp(y + (k - h) * w, y, p[:, c]) for c in range(3)], 1)
    land = np.median(b[k - 5:k - 1, 884:898].reshape(-1, 3), 0); new = q[:, None] * (1 - _W['head'][..., None]) + land * _W['head'][..., None]; m = _W['clear'][..., None]
    noise = b[:330] - nd.gaussian_filter(b[:330], (2, 2, 0)); b = b.copy(); b[:330] = b[:330] * (1 - m) + (new + .5 * np.clip(noise, -4, 4)) * m; print(f'   coast {t}: horizon {k} -> {h}'); return b
def fitted(a, t):
    """The bare picture in the colours of picture a (it is a new painting: a touch different), measured beside the trees."""
    b = coast(op(f'{H}/music/hill-bare-{t}.png'), t); near = np.zeros((1024, 1536), bool)
    for x, y, w, h in (PALM, TREE): near[y:y + h, x:x + w] = True
    w = (glass() > .98) & ~near; f = lambda z: np.dstack([G(z[..., k] * w, 26) for k in range(3)]) / np.maximum(G(w.astype(float), 26), 1e-4)[..., None]
    return b * np.clip(f(a) / np.maximum(f(b), 1), .85, 1.18)
def bare(a, t):
    m = glass() * sum((xx >= x0) & (xx < x1) for x0, x1 in PANES); m = nd.minimum_filter(m, 3)[..., None]
    return (a * (1 - m) + fitted(a, t) * m).clip(0, 255)
def line(x0, y0, x1, y1, w):                                      # a trunk: soft-edged, w px wide
    t = np.clip((yy - y0) / (y1 - y0), 0, 1); return np.clip((w / 2 + .5 - np.abs(xx - (x0 + (x1 - x0) * t))), 0, 1) * (yy >= y0) * (yy <= y1)
def shapes():
    """One cut-out for every hour: what differs between the raw pictures with and without the trees, all four hours together."""
    d = {t: np.abs((a := op(f'{H}/music/music-s-{t}.png')) - fitted(a, t)).max(2) for t in T}; out = []
    crown = lambda pts: G(poly(pts), 1.6)
    for near, (x, y, w, h), trunk in (((crown([(504, 234), (508, 219), (522, 213), (538, 214), (551, 224), (552, 242), (543, 254), (532, 262), (524, 262), (512, 252)])), (510, 216, 38, 38), line(529.3, 246, 528.4, 370, 3.0)),
                                      (crown([(916, 268), (928, 252), (950, 241), (975, 238), (1000, 247), (1021, 262), (1029, 290), (1018, 301), (1000, 309), (976, 313), (950, 307), (928, 297), (915, 283)]), (935, 250, 80, 40), line(973.5, 290, 972, 364, 3.6))):
        n = np.mean([d[t] / np.percentile(d[t][y:y + h, x:x + w], 75) for t in T], 0); out.append(np.maximum(np.clip((n - .16) / .34, 0, 1) * near, trunk))
    # (the big tree's lowest leaves hang in front of the hillside, green on green: taken along with it, softly)
    out[1] = np.maximum(out[1], .92 * G(poly([(924, 288), (1023, 290), (1011, 310), (993, 326), (973, 334), (953, 325), (935, 308)]), 2.6))
    return out
def poly(pts):
    from PIL import ImageDraw
    i = Image.new('L', (1536, 1024)); ImageDraw.Draw(i).polygon(pts, fill=255); return np.asarray(i) / 255.
if __name__ == '__main__':
    import sys; OLD = sys.argv[1]                                 # the finished pictures as they were WITH the trees (music-s-<time>.webp; from git: 6ccaf03)
    al = shapes()
    for t in T:
        f, b = op(f'{OLD}/music-s-{t}.webp'), op(f'{P}music-s-{t}.webp'); sheet = Image.new('RGBA', (2 * max(PALM[2], TREE[2]), 2 * (PALM[3] + TREE[3])))
        for i, (x, y, w, h) in enumerate((PALM, TREE)):
            a = np.clip((al[i] - .22) / .72, 0, 1)                                                          # (drawn in a touch: no rim of the old sky)
            # its colour: its own where it is solid, at the edges that of the leaves just inside (never the sky's)
            c, w0 = f.copy(), (a > .93).astype(float); left = a <= .93
            for r in (1, 2, 4, 9, 30):                                                                    # (from the nearest leaves; further out from further leaves)
                d = G(w0, r); ok = left & (d > .04); near = np.dstack([G(f[..., k] * w0, r) for k in range(3)]) / np.maximum(d, 1e-6)[..., None]; c[ok] = near[ok]; left &= ~ok
            big = lambda z: np.asarray(Image.fromarray(z[y:y + h, x:x + w].astype('float32')).resize((2 * w, 2 * h), Image.BICUBIC)).clip(0, 255)
            q = np.dstack([big(c[..., k]) for k in range(3)] + [big(a * 255)])
            sheet.paste(Image.fromarray(q.clip(0, 255).astype('uint8'), 'RGBA'), (0, 2 * PALM[3] * i))
        sheet.save(f'{P}hill-trees-{t}.webp', 'webp', quality=90, alpha_quality=95, method=6)
