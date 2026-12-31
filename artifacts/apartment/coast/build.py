#!/usr/bin/env python3
"""THE WHOLE COAST as it is seen from the balcony's rail (Robb: "the entire shore line"): the panorama every other window shows (make-outside.py pans(),
kept to the pixel), carried on to the left, to the right and downward by the image model's own paintings of those parts (left-<t>.png, right-<t>.png:
that picture's px, moved by LEFT / RIGHT; prompts/coast.txt).
   whole(t, pan) -> 1028 x 2120 x 3: desk px x -20.3 .. 1691, y -90.3 .. 740 at K = 1536 / 1240"""
import os, sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd
H = os.path.dirname(os.path.abspath(__file__)) + '/'; sys.path.insert(0, H + '..'); import oneshape
K = 1536 / 1240; W, R = 2120, 1028; COL, ROW = 372, 74          # (wide px = the panorama's px + COL, - ROW)
SIDES = {'left': 495, 'right': -347}; DOWN = -78                 # the paintings' px = the panorama's + these
G = nd.gaussian_filter; soft = lambda z: z * z * (3 - 2 * z)
def side(name, t, pan, day=None):
    """One painting, laid exactly on the panorama where they overlap, in its tone."""
    a = np.asarray(Image.open(f'{H}{name}-{t}.png').convert('RGB').resize((1536, 1024), Image.LANCZOS)).astype(float); dx = SIDES[name]
    kn = np.zeros((1024, 1536, 3)); on = np.zeros((1024, 1536)); x0, x1 = max(0, dx), min(1536, 1536 + dx); kn[:946, x0:x1] = pan[78:1024, x0 - dx:x1 - dx]; on[:946, x0:x1] = 1
    for _ in range(2):      # (by its edges, near the join, not where the sea has waves of its own)
        see = nd.binary_erosion(on > 0, iterations=8).astype(float); see[:270] *= .0 if name == 'right' else 1; E, Q = oneshape.edges(kn, see), oneshape.edges(a, see); box = (x0 + 10, 280, x0 + 520, 930) if name == 'left' else (x1 - 520, 420, x1 - 10, 930); u, v, c = oneshape.place(E, Q, box); print(name, t, 'off by', round(float(u), 2), round(float(v), 2), 'sure', round(float(c), 2)); a = np.dstack([nd.shift(a[..., k], (-v, -u), order=3, mode='nearest') for k in range(3)])
    # its tone: row by row what the two show in the 260 px beside the join
    x0, x1 = (x0 + 6, x0 + 266) if name == 'left' else (x1 - 266, x1 - 6); f = lambda z: np.stack([G(z[:, x0:x1, k].mean(1)[:940], 14, mode='nearest') for k in range(3)], 1)
    g = ((f(kn) + 2) / (f(a) + 2)).clip(.6, 1.6); g = g[np.clip(np.arange(1024), 0, 930)]; return (a * g[:, None]).clip(0, 255), on
def whole(t, pan):
    pan = pan.astype(float); out = np.zeros((R, W, 3)); L, _ = side('left', t, pan); Q, _ = side('right', t, pan); r = np.clip(np.arange(R) - 4, 0, 1023); c = np.arange(W)
    left, right = L[r][:, np.clip(c + 123, 0, 1535)], Q[r][:, np.clip(c - 719, 0, 1535)]; join = soft(np.clip((c - 1012) / 40, 0, 1))[None, :, None]; ext = left * (1 - join) + right * join      # (they meet behind the rail's post)
    x, y = np.meshgrid(c - COL, np.arange(R) + ROW); own = np.minimum.reduce([x - 4, 1531 - x, 1019 - y]); k = soft(np.clip(own / 30, 0, 1))[..., None]; inner = pan[np.clip(y, 0, 1023), np.clip(x, 0, 1535)]; return ext * (1 - k) + inner * k
T = ('morning', 'afternoon', 'evening', 'night'); PUB = H + '../../../code/public/'; ease = lambda v, a, b: soft(np.clip((v - a) / (b - a), 0, 1))
im8 = lambda a: Image.fromarray(a.clip(0, 255).round().astype('uint8'))
def face(w, xs, ys):
    """The wide picture at desk px xs, ys (1-D)."""
    c, r = np.clip((xs + COL / K - 280) * K, 0, W - 1), np.clip((ys + 150 - ROW / K) * K, 0, R - 1); X, Y = np.meshgrid(c, r); return np.dstack([nd.map_coordinates(w[..., k], (Y, X), order=1, mode='nearest') for k in range(3)])
# a room picture's px (1536 x 1024, 79 rows above the view) <-> desk px (horizon on row 193, 202 px higher than in the view)
FX, FY = (np.arange(1536) + .5) * 1670 / 1536, (np.arange(1024) + .5 - 79) * 941 / 866 - 202
def plate(w, day):
    """The land and the sea alone: above them the sky is live."""
    hz = int((193 + 150) * K) - ROW; sky = np.median(day[:, 1250:1850], 1); d = np.abs(day - sky[:, None]).max(2); land = np.zeros((R, W), bool); land[hz - 1:] = True; crest = np.full(W, hz - 1.)
    for x in range(900):
        col = d[hz - 150:hz, x] > (26 if x > COL else 34); q = np.nonzero(col[:-3] & col[1:-2] & col[2:-1])[0]
        if len(q): crest[x] = hz - 150 + q[0]
    crest = nd.median_filter(crest, 5); land |= np.arange(R)[:, None] >= crest[None]; return np.dstack([w, G(land.astype(float), 1.) * 255]), crest
def high(t):
    """sky/high-<t>.webp: the empty sky (open-<t>), 206 rows further up: the way it changes there, slowly coming to rest."""
    a = np.asarray(Image.open(f'{PUB}sky/open-{t}.webp').convert('RGB')).astype(float); top = np.stack([G(a[0:4, :, k].mean(0), 20, mode='nearest') for k in range(3)], 1); low = np.stack([G(a[36:44, :, k].mean(0), 20, mode='nearest') for k in range(3)], 1); step = np.stack([G((top - low)[:, k], 260, mode='nearest') for k in range(3)], 1) / 38; n = np.arange(206, 0, -1)[:, None, None]
    out = np.concatenate([top[None] + step[None] * 60 * (1 - np.exp(-n / 60)) * .8 + np.random.default_rng(1).normal(0, .5, (206, 1670, 1)), a]); im8(out).save(f'{PUB}sky/high-{t}.webp', 'webp', quality=92, method=6)
    if t == 'night': im8(np.repeat(G(out[:, 700:900].mean(1), (3, 0))[:, None], 64, 1)).save(f'{PUB}sky/high-moonless.webp', 'webp', quality=95, method=6)      # (behind a storm, behind fog)
    return np.asarray(im8(out)).astype(float)
def skyrows(t, right):
    """The live sky's own colours at the view's edge, row by row of a room picture (outside.scss .sky)."""
    a = high(t); e = (a[:, -14:-2] if right else a[:, 2:14]).mean(1); r = np.clip(206 + FY, 0, 405); return np.stack([np.interp(r, np.arange(406), G(e[:, k], 1.5)) for k in range(3)], 1), a
def round_corner(name, t, w, day):
    """What lies round the corner, north or south: its own picture, meeting the wide one at the edge they share, under the same sky."""
    north = name == 'north'; a = np.asarray(Image.open(f'{H}{name}-{t}.png').convert('RGB').resize((1536, 1024), Image.LANCZOS)).astype(float)
    if day is not None: a = oneshape.fit(a, day, 'none', None, (np.arange(1024)[:, None] > 445) * np.ones((1, 1536)), say=f'{name} {t}')
    own = a.copy(); x = np.arange(1536.); d = x if north else 1535 - x; edge = face(w, np.array([1667., 1668, 1669]) if north else np.array([1., 2, 3]), FY).mean(1); mine = (a[:, 2:9] if north else a[:, -9:-2]).mean(1)
    f = lambda z: np.concatenate([G(z[:442], (9, 0), mode='nearest'), G(z[442:], (16, 0), mode='nearest')]); g = ((f(edge) + 3) / (f(mine) + 3)).clip(.15, 3); l = g.mean(1, keepdims=True); hue = g / l; sea = slice(446, 640); hue[sea] = G(hue[sea], (45, 0), mode='nearest'); hue[640:] = np.median(hue[690:930], 0); hue[620:660] = G(hue, (9, 0))[620:660]      # (one tint for the sea, one for the land: row by row the sand turned pink)
    g = l * (1 + (.95 if t in ('night', 'evening') else .5) * (hue - 1)); m = np.median(g[460:900], 0); k = np.exp(-(d / 330) ** 2)[None, :, None]; wide_g = np.stack([G(g[:, c], 60, mode='nearest') for c in range(3)], 1); a = a * (g[:, None] * k + (wide_g[:, None] * .75 + m * .25) * (1 - k))
    if north:      # THE SEA AND THE SAND HAVE THE VERY COLOURS of the view west at the edge they share, from the horizon in to the beach (both run off to the far point with the
        # shore); only the waves on it are the painting's own. (A tint could not do it: at night, at sunset and in the morning the painted sea was another sea.) The land: its shade.
        X, Y = np.meshgrid(FX, FY - 193); beach = np.maximum(232 - .2686 * X, 10); deep = Y * 232 / beach; e = face(w, np.arange(1650., 1690), np.arange(193., 560)).mean(1); e = np.stack([G(e[:, c], 3, mode='nearest') for c in range(3)], 1)
        low = np.dstack([np.interp(deep - .4 * (deep - Y) * np.clip((205 - deep) / 40, 0, 1), np.arange(367.), e[:, c]) for c in range(3)]); lum = own @ np.array([.3, .59, .11]); flat = np.where(deep < 256, lum, 0); on = (deep < 256).astype(float); base = G(flat, (7, 40)) / np.maximum(G(on, (7, 40)), 1e-3); wave = ((lum + 6) / (base + 6)).clip(.45, 2.2)
        land = own * (np.median(face(w, np.arange(1500., 1690), np.arange(480., 700)), (0, 1)) + 1) / (np.median(own[690:930, :620], (0, 1)) + 1); m = np.clip((deep - 254) / 5, 0, 1)[..., None]; a = low * wave[..., None] * (1 - m) + land * m
    # the sky: the live one's own rows at the corner; away from it as in the painting (at night simply darker: the moon stands to the west)
    rows, full = skyrows(t, north); prof = np.stack([G(own[60:300, :, c].mean(0), 40, mode='nearest') for c in range(3)], 1); prof = (prof / prof[2 if north else -3]).clip(.75, 1.2)
    if t == 'night': dark = np.median(full[206:356, 700:1000], (0, 1)) / np.maximum(np.median(full[206:356, -14:] if north else full[206:356, :14], (0, 1)), 1); prof = 1 + (dark.clip(.3, 1)[None] - 1) * ease(d, 0, 700)[:, None]
    sky = rows[:, None] * prof[None]
    dk = np.asarray(Image.open(f'{H}{name}-afternoon.png').convert('RGB').resize((1536, 1024), Image.LANCZOS)).astype(float); ref = np.median(dk[:, 200:600] if north else dk, 1); crest = np.full(1536, 441.)
    if not north:
        l = G(dk.mean(2), (.8, 1.5)); q = l[196:456] - l[202:462] > 16       # (a sky only grows lighter downward: the first drop is the hills' crest)
        for c in range(1536): z = np.nonzero(q[:, c])[0]; crest[c] = 200 + z[0] if len(z) else 441
        crest = nd.median_filter(crest, 7)
    land = G((np.arange(1024)[:, None] >= crest[None]).astype(float), 1.)[..., None]
    if not north and t == 'afternoon': i = Image.new('RGBA', (636, 1024), (255, 255, 255, 0)); i.putalpha(im8(land[:, 900:, 0] * 255)); i.save(f'{PUB}rooms/coast-south-mask.png', optimize=True)      # (clouds pass behind the hills)
    return a * land + sky * (1 - land)
def stars(name, seed):
    """A clear night's stars in that piece of sky, a layer of its own (not under clouds, rain, fog): as sparse and as fine as the live ones."""
    r = np.random.default_rng(seed); a = np.zeros((1024, 1536)); crest = 400
    for _ in range(420):
        x, y = r.uniform(2, 1533), r.uniform(2, crest); m = r.random() ** 3.4; b = (.16 + .84 * m) * np.clip((crest + 20 - y) / 160, .1, 1); i, j = int(y), int(x); yy, xx = np.mgrid[i - 2:i + 3, j - 2:j + 3]; z = np.exp(-((yy - y) ** 2 + (xx - x) ** 2) / (.5 + .8 * m)) * b; i0, j0 = max(i - 2, 0), max(j - 2, 0); a[i0:i + 3, j0:j + 3] = np.maximum(a[i0:i + 3, j0:j + 3], z[i0 - i + 2:, j0 - j + 2:][:a[i0:i + 3, j0:j + 3].shape[0], :a[i0:i + 3, j0:j + 3].shape[1]])
    c = np.full((1024, 1536, 4), (226, 234, 255, 0), 'uint8'); c[..., 3] = (a * 255).clip(0, 255); Image.fromarray(c, 'RGBA').crop((0, 0, 1536, 448)).save(f'{PUB}rooms/stars-{name}.webp', 'webp', quality=90, method=6)
def build(do):
    import make_outside as m
    pans = m.pans(); wide = {t: whole(t, pans[t].clip(0, 255)) for t in T}; north, south, day = {}, {}, {}
    for t in ('afternoon', 'morning', 'evening', 'night'):
        if 'plates' in do: p, _ = plate(wide[t], wide['afternoon']); Image.fromarray(p.clip(0, 255).round().astype('uint8'), 'RGBA').save(f'{PUB}rooms/coast-{t}.webp', 'webp', quality=86, method=6)
        for n, out in (('north', north), ('south', south)):
            out[t] = round_corner(n, t, wide[t], day.get(n)); day.setdefault(n, np.asarray(Image.open(f'{H}{n}-afternoon.png').convert('RGB').resize((1536, 1024), Image.LANCZOS)).astype(float))
            if 'plates' in do: im8(out[t]).crop((0, 0, 640, 1024) if n == 'north' else (900, 0, 1536, 1024)).save(f'{PUB}rooms/coast-{n}-{t}.webp', 'webp', quality=86, method=6)      # (the rest is behind the end walls)
    if 'plates' in do: stars('north', 5); stars('south', 8)
    if 'sea' in do:
        b = (290, 212, 1690, 476); end = m.water('rail', b, 256, lambda t: face(wide[t], np.arange(b[0], b[2]) + .5, np.arange(b[1], b[3]) + .5), 3)
        def flat(a): return np.dstack([nd.map_coordinates(a[..., k], np.meshgrid((np.arange(212, 476) + .5 + 202) * 866 / 941 + 79 - .5, (np.arange(660) + .5) * 1536 / 1670 - .5, indexing='ij'), order=1, mode='nearest') for k in range(3)])
        m.water('railn', (0, 212, 660, 476), 256, lambda t: flat(north[t]), 3, end)
if __name__ == '__main__':
    import importlib.util
    q = importlib.util.spec_from_file_location('make_outside', H + '../make-outside.py'); m = importlib.util.module_from_spec(q); sys.modules['make_outside'] = m; q.loader.exec_module(m); build(sys.argv[1:] or ['plates', 'sea'])
