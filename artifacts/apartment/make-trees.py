#!/usr/bin/env python3
"""rooms/<view>-xmas-<light>.webp: the view with the Christmas decorations of the kitchen island (tag christmas-trees): Robb's three glass trees, ornaments in the
wooden bowl, his centerpiece in the bark pot. CONSISTENCY IS THE KEY (Robb): ONE cut-out of each (artifacts/christmas/decor-*.png on blue, from
prompts/decor.sh), ONE place and size (SET), the same in every hour and weather. Only the light on them changes: worked out from what the room's own
stone looks like at that hour. Shadow, reflection in the polished stone and the lit trees' glow are computed; NOTHING ELSE of the picture is touched
(painting each hour by the image model moved, resized and tore things: never again).
  -xmas-off-<light>: the trees with their lights out, for a power dip.   office-n: the bit of it seen through the office door."""
import os, sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd
H = os.path.dirname(os.path.abspath(__file__)); P = H + '/../../code/public/rooms/'; D = H + '/../christmas/decor-'; W, HH = 1536, 1024
yy, xx = np.mgrid[:HH, :W].astype(float); lum = np.array([.3, .59, .11]); EDGE = 570.5; BX, UP = 538.5 + 12, 3                       # (the counter's front edge)
def cut(n, x0=0, x1=1):
    a = np.asarray(Image.open(f'{D}{n}.png').convert('RGB')).astype(float); a = a[:, int(x0 * a.shape[1]):int(x1 * a.shape[1])]
    al = np.clip((1 - (a[..., 2] - a[..., :2].max(2)) / 255 - .12) / .8, 0, 1); al[al < .03] = 0; lab, k = nd.label(al > .5); s = np.bincount(lab.ravel()); s[0] = 0; al *= nd.binary_dilation(np.isin(lab, np.nonzero(s > 400)[0]), iterations=3)
    c = a.copy(); c = (c - (1 - al[..., None]) * np.array([0, 0, 255.])) / np.maximum(al, .2)[..., None]; c[..., 2] = np.minimum(c[..., 2], c[..., :2].max(2) * 1.02); return c.clip(0, 255), al
def box(al): y, x = np.nonzero(al > .5); return x.min(), x.max() + 1, y.min(), y.max() + 1
#      picture, part of its width, middle of its foot x, y, height (px of living-e), half-width of the foot, how round the foot looks
# ONE PLAN of the counter (Robb: the things must stand in the same places from both sides): the middle of each, in feet (x north, y east), its height and the
# half-width of its foot. BOTH pictures' places and sizes are worked out from it; never set a place in one picture alone. The bowl is in the pictures
# themselves, at (24.02, 22.65): make-kitchen.py BOWL / UP in living-e, make-kitchen-room.py in kitchen-w.
PLAN = {'green': (26.90, 22.65, 2.036, .3235), 'gold': (25.45, 22.65, 1.655, .289), 'dark': (26.20, 22.30, 1.274, .2575), 'pot': (22.45, 22.65, 1.512, .2566)}; TOP = 1.55
def seen(n, cam, way):
    """From a camera spot looking east (way 1) or west (-1): middle px, row of the foot's near edge, height px, half-width px."""
    x, y, h, r = PLAN[n]; d = way * (y - cam[1]); return 768 - way * (x - cam[0]) / d * 768, 442 + TOP / (d - r) * 768, h / d * 768, r / d * 768
SRC = {'green': ('off', .13, .39, 4.2), 'gold': ('off', .635, .87, 3.8), 'dark': ('off', .395, .625, 3.8), 'pot': ('pot', 0, 1, 3.5)}
SET = {n: (*SRC[n][:3], *seen(n, (21, 12), 1), SRC[n][3]) for n in ('green', 'gold', 'dark', 'pot')}
def fit(c, al, b, h):
    x0, x1, y0, y1 = b; k = h / (y1 - y0); w = round((x1 - x0) * k); pre = np.dstack([c * al[..., None], al * 255])[y0:y1, x0:x1]
    o = np.dstack([np.asarray(Image.fromarray(pre[..., i].astype('float32'), 'F').resize((w, round(h)), Image.LANCZOS)) for i in range(4)]).clip(0, 255); o = nd.gaussian_filter(o, (.42, .42, 0)); q = o[..., 3:] / 255; return o[..., :3] / np.maximum(q, .02), q[..., 0]
SPR = {}
for n, (src, a, b, fx, fy, h, r, e) in SET.items():
    c, al = cut(src, a, b); bb = box(al); off, q = fit(c, al, bb, h); lit = None
    if src == 'off': cl, all_ = cut('lit', a, b); cl = np.where(all_[..., None] > .6, cl, c); lit = fit(cl, al, bb, h)[0]           # (the SAME outline, lit)
    x0, x1, y0, y1 = bb; foot = np.nonzero(al[y1 - max(4, (y1 - y0) // 40)] > .5)[0].mean(); X = fx - (foot - x0) * h / (y1 - y0); SPR[n] = (off, lit, q, round(X), round(fy + 1 - q.shape[0]))
c, al = cut('heap'); HEAP = (*fit(c, al, box(al), 47), 0, 0); HX, HY = round(BX - HEAP[0].shape[1] / 2), 547 - UP - HEAP[0].shape[0]
RIM = np.where(np.abs(xx - BX) < 44.4, 534.8 - UP + 5.6 * np.sqrt(np.clip(1 - ((xx - BX) / 44.4) ** 2, 0, 1)), 0)          # the bowl's front rim: the ornaments lie behind it
def full(p, X, Y, q=None): z = np.zeros((HH, W) + p.shape[2:]); z[Y:Y + p.shape[0], X:X + p.shape[1]] = p; return z
STONE = {'green': (300, 330, 556, 569), 'dark': (372, 408, 566, 570), 'gold': (455, 485, 550, 569), 'pot': (640, 700, 550, 569), 'heap': (620, 670, 548, 569)}
def shine(lit, col, glow):
    """The lit tree as the photo has it, deep in colour, its little lamps the brightest thing; what the room's light puts on the glass only where that is more."""
    l = lit / 255; b = (l @ lum)[..., None]; l = l ** 1.12 * (.80 + .45 * np.clip((b - .55) / .35, 0, 1)) * np.array([1.03, .97, .80]); return np.maximum(l.clip(0, 1) * 255 * glow, col * .8)
def compose(base, glow):
    """base: the finished kitchen at that hour. glow: how strongly the trees shine (0: off)."""
    z = base.copy(); touched = np.zeros((HH, W)); objs = {}; light = {}
    st = np.median(np.concatenate([base[y0:y1, x0:x1].reshape(-1, 3) for x0, x1, y0, y1 in STONE.values()]), 0)              # one light for all of them
    tile = np.median(base[455:505, 596:640].reshape(-1, 3), 0); k = .55 * st / 215 + .45 * tile / 215            # (they stand upright: half the light of the stone, half that of the tiles behind)
    top = np.clip((yy - 542.5) / 1.5, 0, 1) * np.clip(EDGE - yy + .5, 0, 1) * (xx > 262) * (xx < 828)                         # the counter's top face
    for n in SET:
        off, lit, q, X, Y = SPR[n]; col = off * k * (.93 if n != 'pot' else .88)
        if lit is not None and glow: col = shine(lit, col, glow)
        objs[n] = (full(col, X, Y), full(q, X, Y)); 
        _, _, _, fx, fy, h, r, ee = SET[n]
        # its shadow: a dark line under the foot, a soft one round it, a little to the right by day (the windows are behind the viewer, left)
        d = np.hypot((xx - fx) / r, (yy - (fy - ee)) / ee); near = np.exp(-np.clip(d - 1, 0, 9) ** 2 / .05); wide = np.exp(-np.clip(np.hypot((xx - fx - 4) / (r * 1.25), (yy - (fy - ee) + 1) / (ee * 1.9)) - .85, 0, 9) ** 2 / .35)
        dark = 1 - top * ((.42 if not glow or n == 'pot' else .22) * near + (.20 if not glow or n == 'pot' else .05) * wide); z *= dark[..., None]; touched = np.maximum(touched, np.clip((1 - dark) * 30, 0, 1))
    for n in SET:
        c, q = objs[n]; _, _, _, fx, fy, h, r, ee = SET[n]; line = (fy - ee) + ee * np.sqrt(np.clip(1 - ((xx - fx) / (r * 1.04)) ** 2, 0, 1)); deep = yy - line; inside = (np.abs(xx - fx) < r) & (deep > 0)
        src = nd.map_coordinates(np.pad(c[..., 0], 1), [np.clip(2 * line - yy, 0, HH - 1) + 1, xx + 1], order=1) * 0; pic = np.dstack([nd.map_coordinates(c[..., i], [np.clip(2 * line - yy - 1, 0, HH - 1), xx], order=1) for i in range(3)])
        m = nd.gaussian_filter(inside.astype(float), (0, .9)) * top; pic = nd.gaussian_filter(pic * inside[..., None], (1.1, 1.3, 0)) / np.maximum(nd.gaussian_filter(inside.astype(float), (1.1, 1.3)), .05)[..., None]
        s = (.92 if glow and n != 'pot' else .66) * np.exp(-np.clip(deep, 0, 99) / 11) * m; z = z * (1 - s[..., None]) + np.maximum(pic, z * .25 if n == 'pot' else 0) * s[..., None]; touched = np.maximum(touched, np.clip(s * 25, 0, 1))
        if glow and n != 'pot':                 # the pool of its light on the stone
            off, lit, qq, X, Y = SPR[n]; hue = (lit * qq[..., None]).reshape(-1, 3).sum(0) / qq.sum(); d = np.hypot((xx - fx) / (r * 1.9), (yy - (fy - ee)) / (ee * 3.2)); g = np.exp(-d ** 2 * 1.1) * top * glow * {'green': .40, 'gold': .46, 'dark': .20}[n]; g[g < .012] = 0
            z = 255 - (255 - z) * (1 - g[..., None] * hue / 255); touched = np.maximum(touched, np.clip(g * 25, 0, 1))
    # the ornaments, in the shade of the bowl low down
    hc, hq = full(HEAP[0], HX, HY), full(HEAP[1], HX, HY); inb = np.clip(RIM - yy + .5, 0, 1); hq = hq * inb; low = 1 - .45 * np.clip((yy - 528 + UP) / 12, 0, 1); hollow = (np.hypot((xx - BX) / 43, (yy - 535.6 + UP) / 4.6) < 1) * inb; hollow = nd.gaussian_filter(hollow, .6) * .6
    z = z * (1 - hollow[..., None]); touched = np.maximum(touched, np.clip(hollow * 4, 0, 1)); hc = hc * k * low[..., None]
    if glow: hc = hc + SPR['gold'][1].mean((0, 1)) * glow * .10 * np.clip((BX - 8 - xx) / 40, 0, 1)[..., None] * (hc.mean(2, keepdims=True) / 90)
    objs['heap'] = (hc, hq)
    for n in ('green', 'gold', 'heap', 'dark', 'pot'): c, q = objs[n]; z = z * (1 - q[..., None]) + c.clip(0, 255) * q[..., None]; touched = np.maximum(touched, q)
    solid = np.maximum.reduce([objs[n][1] for n in objs]); return z, touched, solid, k
def save(z, n):
    """The whole view with the things in it, one SOLID picture (Robb saw a ring on the stone where a see-through layer ended: no layer, no edge)."""
    Image.fromarray(z.clip(0, 255).round().astype('uint8')).save(f'{P}{n}.webp', 'webp', quality=92, method=6, use_sharp_yuv=True)
GLOW = {'evening': 1.0, 'dull-evening': .92, 'night': .96}
def door(base, glow, k):
    """office-n: the island's far end stands in the living room's doorway: of all this only the green tree is seen, half behind the jamb (worked out from the two cameras)."""
    off, lit, q, _, _ = SPR['green']; h = 71; f = h / off.shape[0]; w = round(off.shape[1] * f); rs = lambda a: np.dstack([np.asarray(Image.fromarray(a[..., i].astype('float32'), 'F').resize((w, h), Image.LANCZOS)) for i in range(a.shape[2])])
    col = off * k * .9
    if glow: col = shine(lit, col, glow)
    pre = rs(np.dstack([col * q[..., None], q * 255])).clip(0, 255); a = pre[..., 3] / 255; c = pre[..., :3] / np.maximum(a, .02)[..., None]; z = base.copy(); m = np.zeros((HH, W)); X, Y = 1390 - w // 2, 370 - h; a = full(a, X, Y) * np.clip(1411.5 - xx, 0, 1); c = full(c, X, Y); return z * (1 - a[..., None]) + c * a[..., None], a
# ---- the same things from INSIDE the kitchen (kitchen-w): each stands on the same spot of the stone, found from its foot in living-e and the two cameras
def near(n): x, foot, h, r = seen(n, (24.5, 25.8), -1); return x, foot, h, r
KW = {}
def kitchen(rgba, glow):
    base, al = rgba[..., :3], rgba[..., 3] / 255; z = base.copy(); st = np.median(np.concatenate([base[780:900, 830:960].reshape(-1, 3), base[780:900, 300:440].reshape(-1, 3)]), 0); k = .80 * st / 215; k = k * min(1, .95 / k.max()); solid = np.zeros((HH, W)); stone = np.clip((yy - 716) / 2, 0, 1)
    if not KW:
        for n, (src, a, b, *_r) in SET.items():
            fx, fy, h, foot_r = near(n); c, q = cut(src, a, b); c, q = (c[:, ::-1], q[:, ::-1]) if src != 'off' else (c, q);      # (seen from behind: the other way round)
            bb = box(q); off, m = fit(c, q, bb, h); lit = None
            if src == 'off': cl, ql = cut('lit', a, b); cl = np.where(ql[..., None] > .6, cl, c); lit = fit(cl, q, bb, h)[0]
            x0, x1, y0, y1 = bb; foot = np.nonzero(q[y1 - max(4, (y1 - y0) // 40)] > .5)[0].mean(); KW[n] = (off, lit, m, round(fx - (foot - x0) * h / (y1 - y0)), round(fy + 1 - m.shape[0]), fx, fy, foot_r)
        c, q = cut('heap'); c, q = c[:, ::-1], q[:, ::-1]; KW['heap'] = fit(c, q, box(q), 166)
    def put(p, X, Y):
        o = np.zeros((HH, W) + p.shape[2:]); y0, y1, x0, x1 = max(Y, 0), min(Y + p.shape[0], HH), max(X, 0), min(X + p.shape[1], W); o[y0:y1, x0:x1] = p[y0 - Y:y1 - Y, x0 - X:x1 - X]; return o
    order = sorted(SET, key=lambda n: KW[n][6]); objs = {}
    for n in order:
        off, lit, m, X, Y, fx, fy, r = KW[n]; col = shine(lit, off * k, glow) if lit is not None and glow else off * k * (.93 if n != 'pot' else .88); objs[n] = (put(col, X, Y), put(m, X, Y)); e = r * .36
        d = np.hypot((xx - fx) / r, (yy - (fy - e)) / e); dark = 1 - stone * ((.45 if not glow or n == 'pot' else .24) * np.exp(-np.clip(d - 1, 0, 9) ** 2 / .05) + (.22 if not glow or n == 'pot' else .06) * np.exp(-np.clip(np.hypot((xx - fx) / (r * 1.3), (yy - (fy - e) - e * .5) / (e * 2)) - .85, 0, 9) ** 2 / .35)); z *= dark[..., None]
        line = (fy - e) + e * np.sqrt(np.clip(1 - ((xx - fx) / (r * 1.03)) ** 2, 0, 1)); deep = yy - line; ins = nd.gaussian_filter(((np.abs(xx - fx) < r) & (deep > 0)).astype(float), (0, 2)) * stone; pic = np.dstack([nd.map_coordinates(objs[n][0][..., i], [np.clip(2 * line - yy - 2, 0, HH - 1), xx], order=1) for i in range(3)]); pic = nd.gaussian_filter(pic, (4, 3, 0)); s = (.62 if glow and n != 'pot' else .34) * np.exp(-np.clip(deep, 0, 999) / 46) * ins; z = z * (1 - s[..., None]) + pic * s[..., None]
        if glow and n != 'pot': hue = (lit * m[..., None]).reshape(-1, 3).sum(0) / m.sum(); d = np.hypot((xx - fx) / (r * 2.1), (yy - fy) / (e * 3.4)); g = np.exp(-d ** 2 * 1.1) * stone * glow * {'green': .36, 'gold': .42, 'dark': .2}[n]; g[g < .01] = 0; z = 255 - (255 - z) * (1 - g[..., None] * hue / 255)
    # the ornaments lie IN the bowl: behind the front of its rim, over the back of it
    hc, hq = KW['heap']; X, Y = round(630.5 - hc.shape[1] / 2), 778 - hc.shape[0]; c, q = put(hc * k, X, Y), put(hq, X, Y); rim = 724 + 47 * np.sqrt(np.clip(1 - ((xx - 630.5) / 162) ** 2, 0, 1)); q = q * np.clip(rim - yy + .5, 0, 1) * (np.abs(xx - 630.5) < 162); low = 1 - .5 * np.clip((yy - rim + 34) / 34, 0, 1); hollow = nd.gaussian_filter((np.hypot((xx - 630.5) / 162, (yy - 724) / 46) < 1).astype(float), 1.5) * .45
    z *= 1 - hollow[..., None]; objs['heap'] = (c * low[..., None], q)
    for n in ['heap', *order]: c, q = objs[n]; z = z * (1 - q[..., None]) + c.clip(0, 255) * q[..., None]; solid = np.maximum(solid, q)
    return np.dstack([z, np.maximum(al, solid) * 255]), solid
def kitchens():
    for t in ('morning', 'afternoon', 'evening', 'night', 'dull-afternoon', 'dull-evening'):
        a = np.asarray(Image.open(f'{P}kitchen-w-{t}.webp').convert('RGBA')).astype(float); sv = lambda q, n: Image.fromarray(q.clip(0, 255).round().astype('uint8'), 'RGBA').save(f'{P}{n}.webp', 'webp', quality=90, method=6)
        z, solid = kitchen(a, GLOW.get(t, 0)); sv(z, f'kitchen-w-xmas-{t}')
        if t in ('evening', 'night', 'dull-evening'): sv(kitchen(a, 0)[0], f'kitchen-w-xmas-off-{t}')
        print('kitchen-w', t, flush=True)
    Image.fromarray((solid * 255).clip(0, 255).astype('uint8')).save(f'{H}/renders/xmas-kitchen-w.png')
# ---- and from the BALCONY, in through the open doors (balcony-e): the same plan, twice as far off
BE = {}
def balcony(base, glow):
    z, solid = base.copy(), np.zeros((HH, W)); cam = (21.0, 2.2); bx, by = 768 - 768 * (24.02 - 21) / (22.65 - 2.2), 484.5; f = 9.8 / 19.6 * 1.04; k = .82 * np.median(base[494:499, 560:640].reshape(-1, 3), 0) / 215
    if not BE:
        for n, (src, a, b, *_r) in SET.items():
            fx, fy, h, r = seen(n, cam, 1); c, q = cut(src, a, b); bb = box(q); off, m = fit(c, q, bb, h); lit = None
            if src == 'off': cl, ql = cut('lit', a, b); cl = np.where(ql[..., None] > .6, cl, c); lit = fit(cl, q, bb, h)[0]
            x0, x1, y0, y1 = bb; foot = np.nonzero(q[y1 - max(4, (y1 - y0) // 40)] > .5)[0].mean(); BE[n] = (off, lit, m, round(fx - (foot - x0) * h / (y1 - y0)), round(fy + 1 - m.shape[0]), fx, fy, r)
        c, q = cut('heap'); BE['heap'] = fit(c, q, box(q), 47 * f)
    stone = np.clip((yy - 492) / 2, 0, 1) * np.clip((506 - yy) / 2, 0, 1)
    hc, hq = BE['heap']; X, Y = round(bx - hc.shape[1] / 2), round(by + 6 - hc.shape[0]); rim = by + 2.6 * np.sqrt(np.clip(1 - ((xx - bx) / 22.5) ** 2, 0, 1)); c, q = full(hc * k, X, Y), full(hq, X, Y) * np.clip(rim - yy + .5, 0, 1) * (np.abs(xx - bx) < 22.5); z = z * (1 - q[..., None]) + c * q[..., None]; solid = np.maximum(solid, q)
    for n in sorted(SET, key=lambda n: -PLAN[n][1]):
        off, lit, m, X, Y, fx, fy, r = BE[n]; col = shine(lit, off * k, glow) if lit is not None and glow else off * k * .9; z *= (1 - stone * .3 * np.exp(-np.clip(np.hypot((xx - fx) / (r * 1.2), (yy - fy + 1) / 2.4) - .8, 0, 9) ** 2 / .4))[..., None]
        if glow and n != 'pot': hue = (lit * m[..., None]).reshape(-1, 3).sum(0) / m.sum(); g = np.exp(-np.hypot((xx - fx) / (r * 2.1), (yy - fy) / 7) ** 2 * 1.1) * stone * glow * .36; z = 255 - (255 - z) * (1 - g[..., None] * hue / 255)
        c, q = full(col, X, Y), full(m, X, Y); z = z * (1 - q[..., None]) + c.clip(0, 255) * q[..., None]; solid = np.maximum(solid, q)
    return z, solid
def balconies():
    for t in ('morning', 'afternoon', 'evening', 'night', 'dull-afternoon', 'dull-evening'):
        a = np.asarray(Image.open(f'{P}balcony-e-{t}.webp').convert('RGB')).astype(float); z, solid = balcony(a, GLOW.get(t, 0)); save(z, f'balcony-e-xmas-{t}')
        if t in ('evening', 'night', 'dull-evening'): save(balcony(a, 0)[0], f'balcony-e-xmas-off-{t}')
    Image.fromarray((solid * 255).clip(0, 255).astype('uint8')).save(f'{H}/renders/xmas-balcony-e.png'); print('balcony-e')
if __name__ == '__main__' and sys.argv[1:] == ['balcony']: balconies(); sys.exit()
if __name__ == '__main__' and sys.argv[1:] == ['kitchen']: kitchens(); sys.exit()
if __name__ == '__main__':
    op = lambda v, t: np.asarray(Image.open(f'{P}{v}-{t}.webp').convert('RGB')).astype(float)
    for t in ('morning', 'afternoon', 'evening', 'night', 'dull-afternoon', 'dull-evening'):
        z, m, solid, k = compose(op('living-e', t), GLOW.get(t, 0)); save(z, f'living-e-xmas-{t}'); zo, mo = door(op('office-n', t), GLOW.get(t, 0), k); save(zo, f'office-n-xmas-{t}'); print(t, 'light', k.round(2), flush=True)
        if t in ('night', 'dull-evening'): z, _, _, k = compose(op('living-e', t), 0); save(z, f'living-e-xmas-off-{t}'); save(door(op('office-n', t), 0, k)[0], f'office-n-xmas-off-{t}')
    for v, q in (('living-e', solid), ('office-n', mo)): Image.fromarray((q * 255).clip(0, 255).astype('uint8')).save(f'{H}/renders/xmas-{v}.png')          # (where the things themselves are: make-flash.py)
    kitchens(); balconies()
    Image.fromarray(((m > .004) * 255).astype('uint8')).save(H + '/renders/xmas-touched.png')
