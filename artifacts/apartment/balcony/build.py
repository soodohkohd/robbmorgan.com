#!/usr/bin/env python3
"""The balcony one can walk out on, from the image model's pictures (<n|e|s|w>-<time>.png; layout ../make-balcony.py, prompts/balcony.txt, balcony-times.sh):
  code/public/rooms/balcony-<w|n|s>-<time>.webp   the rail, the end walls, plants and table, everything outdoors cut out (flat blue in the picture); -mask.png
  code/public/rooms/balcony-e-<time>.webp         in through the open doors, with Robb's photographs in the frames and the living room's own dining lamp
The coast behind them is coast/build.py's. Then: ../make-dull.py balcony-n,balcony-e,balcony-s,balcony-w; ../make-flash.py finish; ../make-trees.py balcony.
   ../../.venv-blender/bin/python balcony/build.py [view,...]"""
import importlib.util, os, sys
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd
H = os.path.dirname(os.path.abspath(__file__)) + '/'; A = H + '../'; P = A + '../../code/public/rooms/'; sys.path.insert(0, A); import oneshape as O, tone
q = importlib.util.spec_from_file_location('kroom', A + 'kitchen-room/build.py'); KR = importlib.util.module_from_spec(q); q.loader.exec_module(KR); F = KR.F
T = ('afternoon', 'morning', 'evening', 'night'); G = nd.gaussian_filter; op = lambda n: np.asarray(Image.open(H + n).convert('RGB').resize((1536, 1024), Image.LANCZOS)).astype(float)
EX, EY, EZ = 21.0, 2.2, 4.6                         # where one stands (make-balcony.py)
def frame(v, wall, u, z, w, h, mat):
    """The blank paper's corners in a view, from the two cameras. wall: (axis, at) as in make-rooms.py."""
    hw, hh = w / 2 + mat, h / 2 + mat; at = wall[1] + (.065 if wall[0] == 'y' and wall[1] < 20 else -.065); o = []
    for du, dz in ((-hw, hh), (hw, hh), (hw, -hh), (-hw, -hh)):
        x, y = (at, u + du) if wall[0] == 'y' else (u + du, at); f, r = {'e': (y - EY, EX - x), 'n': (x - EX, y - EY), 's': (EX - x, EY - y)}[v]; o.append((768 + 768 * r / f, 442 + 768 * (EZ - z - dz) / f))
    return o if o[0][0] < o[1][0] else [o[1], o[0], o[3], o[2]]
FRAMES = {'e': [('26-laguna-palm-ocean.webp', 1.5, .11, frame('e', ('y', 30.75), 15.6, 5.2, 2.7, 1.8, .3)), ('12-ca-trees-sunset.webp', 1.5 / 2.2, .11, frame('e', ('y', 13.25), 13.25, 5.2, 1.5, 2.2, .26)),
                ('30-malibu-shore.webp', 1.5, .1, frame('e', ('y', 30.75), 27.2, 5.95, 2.5, 1.66, .26)), ('13-cliffs-sunset.webp', 1.5, .1, frame('e', ('y', 18.25), 26.05, 5.75, 2.9, 1.93, .28))],
          'n': [('35-coast-palm-myles.webp', 1.6 / 2.4, .11, frame('n', ('y', 30.75), 7.4, 5.2, 1.6, 2.4, .28)), ('29-malibu-myles.webp', 2, .1, frame('n', ('x', 14.75), 38.5, 6.35, 3.6, 1.8, .26))],
          's': [('32-malibu-audibert.webp', 1.6 / 2.4, .11, frame('s', ('y', 13.25), 6.9, 5.2, 1.6, 2.4, .26))]}
SEEN = {'35-coast-palm-myles.webp': [(1257, 1300)], '32-malibu-audibert.webp': [(0, 229), (404, 440)]}      # (behind the post, behind the curtain: only so much of the paper shows)
def paper(a, quad, f):
    """Where in that quad the blank paper is really seen (not the post, the curtain, a door frame before it), and its own corners: the painting's frames
    stand up to a few px from the model's."""
    x0, x1 = min(p[0] for p in quad) - 9, max(p[0] for p in quad) + 9; y0, y1 = min(p[1] for p in quad) - 9, max(p[1] for p in quad) + 9; x0, y0, x1, y1 = [int(v) for v in (max(x0, 0), y0, min(x1, 1536), y1)]
    c = a[y0:y1, x0:x1]; l = c.min(2); lab, n = nd.label(l > .74 * np.percentile(l, 90)); k = np.bincount(lab.ravel())[1:].argmax() + 1; m = np.zeros((1024, 1536)); m[y0:y1, x0:x1] = nd.binary_fill_holes(lab == k)
    if f in SEEN:
        m[:] = 0
        for p, q in SEEN[f]: p = max(p, x0); q = min(q, x1); z = a[y0:y1, p:q].min(2); m[y0:y1, p:q] = nd.binary_opening(nd.binary_fill_holes(z > .72 * np.percentile(z, 88)), iterations=1)
    return m > 0
def fitted(m, quad):
    """The quad moved (and stretched up or down) onto the paper as it is seen."""
    xs = np.nonzero(m.any(0))[0]; q = np.array(quad, float); L, Rr = (q[0] + q[3]) / 2, (q[1] + q[2]) / 2; side = lambda cols: (np.median([np.nonzero(m[:, c])[0][0] for c in cols]), np.median([np.nonzero(m[:, c])[0][-1] + 1 for c in cols])); n = max(3, len(xs) // 8)
    a, b = xs[n // 2:n // 2 + n], xs[-n // 2 - n:-n // 2]; ta, ba = side(a); tb, bb = side(b); xa, xb = a.mean() + .5, b.mean() + .5; at = lambda x, u, v: u + (v - u) * (x - xa) / max(xb - xa, 1)
    lx = xs[0] if abs(xs[0] - L[0]) < 8 else L[0]; rx = xs[-1] + 1 if abs(xs[-1] + 1 - Rr[0]) < 8 else Rr[0]; return [(lx, at(lx, ta, tb)), (rx, at(rx, ta, tb)), (rx, at(rx, ba, bb)), (lx, at(lx, ba, bb))]
def cutout(v, day):
    """1 = this side of the rail. The flat blue of the afternoon's picture is the open air; only looked for where the model has it open."""
    air = 1 - np.asarray(Image.open(f'{A}renders/raw-balcony-{v}-afternoon.png').getchannel('A').resize((1536, 1024), Image.LANCZOS)) / 255.; zone = nd.binary_dilation(air > .5, iterations=9)
    if v == 's': zone[600:1024, 720:1180] = True      # (the leaves are the painting's own)
    if v == 'n': zone[800:1024, 490:660] = True       # (beside the deck's edge)
    B = np.median(day[air > .99], 0); d = day - B; solid = np.abs(d).max(2) > 70; near = np.dstack([G(np.where(solid, day[..., c], 0), 2.2) for c in range(3)]) / np.maximum(G(solid.astype(float), 2.2), 1e-3)[..., None]; f = near - B; t = (d * f).sum(2) / np.maximum((f * f).sum(2), 900)
    t = np.where(G(solid.astype(float), 2.2) > .02, t, 0); leaf = np.zeros(t.shape, bool); leaf[580:, 700:1180] = v == 's'; t = np.where(leaf, np.clip((t - .07) / .86, 0, 1), np.clip((t - .05) / .6, 0, 1))      # (a cable is thinner than a px: drawn a little stronger, or it breaks into dashes)
    return np.where(zone, t, 1)
yy, xx = np.mgrid[:1024, :1536].astype(float)
# THE RAIL RUNS ON round the corner in one piece: its bar's top, front edge and underside in the side views, and where the view west has them (rows at the edge
# they share). Further along, the bar runs toward the point 768, 442, and what is moved there moves with it.
RAIL = {'n': [(815, 820), (842.5, 834.5), (876, 877.5)], 's': [(810, 820), (836, 834.5), (875, 877.5)]}
def along(v):
    d = xx if v == 'n' else 1535 - xx; f = np.clip(1 - d / 740, .02, 1); return 442 + (yy - 442) / f, f, d
def joined(z, v):
    if v not in RAIL: return z
    r0, f, d = along(v); here, there = zip(*RAIL[v]); dy = np.interp(r0, there, np.array(here) - np.array(there)) * f * np.clip(1 - d / 420, 0, 1) * np.clip((r0 - 780) / 25, 0, 1); go = lambda q: nd.map_coordinates(q, (yy + dy, xx), order=1, mode='nearest'); return go(z) if z.ndim == 2 else np.dstack([go(z[..., c]) for c in range(z.shape[2])])
def like_west(a, v, t):
    """... and has the same light on it there."""
    w = np.asarray(Image.open(f'{P}balcony-w-{t}.webp').convert('RGB')).astype(float); e = lambda q, right: nd.gaussian_filter1d(np.median(q[:, -8:-1] if right else q[:, 1:8], 1), 1.6, axis=0); g = ((e(w, v == 'n') + 6) / (e(a, v == 's') + 6)).clip(.4, 2.4); g[:819], g[878:] = g[823], g[874]
    r0, f, d = along(v); k = np.dstack([np.interp(r0, np.arange(1024.), g[:, c]) for c in range(3)]); m = np.exp(-(d / 260) ** 2) * np.clip((r0 - 812) / 6, 0, 1) * np.clip((884 - r0) / 6, 0, 1); return a * (1 + (k - 1) * m[..., None])
def lamp(a, t, dull=''):
    """The dining lamp is the living room's own (finish.py pendant), at its place and size from here."""
    k = 7.2 / 14.1; cx, cy = 768 - 768 * k, 442 - 190.6 * k; r = np.asarray(Image.open(f'{P}living-n-{t}.webp').convert('RGB')); x0, y0, x1, y1 = 1130, 150, 1334, 334; w, h = round((x1 - x0) * k), round((y1 - y0) * k)
    m = Image.new('L', ((x1 - x0) * 4, (y1 - y0) * 4)); ImageDraw.Draw(m).polygon([((x - x0) * 4, (y - y0) * 4) for x, y in F.SHADE], fill=255); m = np.asarray(m.resize((w, h), Image.LANCZOS)).astype(float)[..., None] / 255; c = np.asarray(Image.fromarray(r[y0:y1, x0:x1]).resize((w, h), Image.LANCZOS)).astype(float)
    # (the painting's own lamp is a little larger: the wall behind it, first)
    X, Y = round(cx - (1231.4 - x0) * k), round(cy - (251.4 - y0) * k); a[Y:Y + h, X:X + w] = a[Y:Y + h, X:X + w] * (1 - m) + c * m
if __name__ == '__main__':
    for v in (sys.argv[1].split(',') if len(sys.argv) > 1 else 'wnse'):
        day = op(f'{v}-afternoon.png'); al = cutout(v, day) if v != 'e' else np.ones((1024, 1536)); see = nd.binary_erosion(al > .97, iterations=3).astype(float)
        jobs = []
        for f, ratio, mat, quad in FRAMES.get(v, []): m = paper(day, quad, f); own = fitted(m, quad) if v == 'e' else quad; print(v, f, [(round(x), round(y)) for x, y in quad], '->', [(round(x), round(y)) for x, y in own]); jobs.append((f, ratio, mat, own, 1 - G(m.astype(float), .5)))
        for t in T:
            a = day.copy() if t == 'afternoon' else O.fit(op(f'{v}-{t}.png'), day, 'balcony-' + v, None, see, say=f'balcony-{v} {t}')
            if v != 'e':      # what is half open air (cables, edges, leaves) carries none of the painted colour
                gone = (al < .02).astype(float); B = np.array([np.median(a[..., c][gone > 0]) for c in range(3)]); solid = (al > .985).astype(float); near = np.dstack([G(a[..., c] * solid, 2) for c in range(3)]) / np.maximum(G(solid, 2), 1e-3)[..., None]
                un = ((a - (1 - al[..., None]) * B) / np.maximum(al, .3)[..., None]).clip(0, near.max(2, keepdims=True) * 1.12 + 10); a = np.where((al > .985)[..., None], a, np.where((al > .3)[..., None] | (G(solid, 2) < .02)[..., None], un, near))
                # (an hour's steel that lies a hair off the afternoon's: no line of the painted air along it)
                deep = nd.binary_erosion(al > .985, iterations=4).astype(float); ins = np.dstack([G(a[..., c] * deep, 3) for c in range(3)]) / np.maximum(G(deep, 3), 1e-3)[..., None]; rim = (al > .3) & ~(deep > 0) & (np.abs(a - B).max(2) < 60) & (G(deep, 3) > .02) & (np.abs(ins - B).max(2) > 25); a = np.where(rim[..., None], ins, a)
            for j in jobs: a = KR.printed(a, *j)
            if v != 'w': a = tone.match(a, 'balcony-' + v, t)
            if v == 'e': lamp(a, t)
            out = al
            if v in RAIL: a, out = like_west(joined(a, v), v, t), joined(al, v)
            assert np.isfinite(a).all(), (v, t)
            Image.fromarray(np.dstack([a, out * 255]).clip(0, 255).round().astype('uint8')).convert('RGB' if v == 'e' else 'RGBA').save(f'{P}balcony-{v}-{t}.webp', 'webp', quality=87, method=6)
        if v != 'e': i = Image.new('RGBA', (1536, 1024), (255, 255, 255, 0)); i.putalpha(Image.fromarray((out * 255).round().astype('uint8'))); i.resize((768, 512), Image.LANCZOS).save(f'{P}balcony-{v}-mask.png', optimize=True)
