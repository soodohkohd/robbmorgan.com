#!/usr/bin/env python3
"""rooms/<view>-xmas-<light>.webp: the view with the Christmas decorations of the kitchen island (tag christmas-trees): Robb's three glass trees, ornaments in the
wooden bowl, his centerpiece in the bark pot. CONSISTENCY IS THE KEY (Robb): ONE cut-out of each (artifacts/christmas/decor-*.png on blue, from
prompts/decor.sh), ONE place and size (SET), the same in every hour and weather. Only the light on them changes: worked out from what the room's own
stone looks like at that hour. Shadow, reflection in the polished stone and the lit trees' glow are computed; NOTHING ELSE of the picture is touched
(painting each hour by the image model moved, resized and tore things: never again).
  -xmas-off-<light>: the trees with their lights out, for a power dip.   office-n: the bit of it seen through the office door."""
import os
import numpy as np
from PIL import Image
from scipy import ndimage as nd
H = os.path.dirname(os.path.abspath(__file__)); P = H + '/../../code/public/rooms/'; D = H + '/../christmas/decor-'; W, HH = 1536, 1024
yy, xx = np.mgrid[:HH, :W].astype(float); lum = np.array([.3, .59, .11]); EDGE = 570.5; BX = 538.5 + 18                       # (the counter's front edge)
def cut(n, x0=0, x1=1):
    a = np.asarray(Image.open(f'{D}{n}.png').convert('RGB')).astype(float); a = a[:, int(x0 * a.shape[1]):int(x1 * a.shape[1])]
    al = np.clip((1 - (a[..., 2] - a[..., :2].max(2)) / 255 - .12) / .8, 0, 1); al[al < .03] = 0; lab, k = nd.label(al > .5); s = np.bincount(lab.ravel()); s[0] = 0; al *= nd.binary_dilation(np.isin(lab, np.nonzero(s > 400)[0]), iterations=3)
    c = a.copy(); c = (c - (1 - al[..., None]) * np.array([0, 0, 255.])) / np.maximum(al, .2)[..., None]; c[..., 2] = np.minimum(c[..., 2], c[..., :2].max(2) * 1.02); return c.clip(0, 255), al
def box(al): y, x = np.nonzero(al > .5); return x.min(), x.max() + 1, y.min(), y.max() + 1
#      picture, part of its width, middle of its foot x, y, height (px of living-e), half-width of the foot, how round the foot looks
SET = {'green': ('off', .13, .39, 350, 556.5, 146, 23.2, 4.2), 'gold': ('off', .635, .87, 428, 555.5, 118, 20.6, 3.8), 'dark': ('off', .395, .625, 390, 563.5, 95, 19.2, 3.8), 'pot': ('pot', 0, 1, 710, 556.5, 109, 18.5, 3.5)}
def fit(c, al, b, h):
    x0, x1, y0, y1 = b; k = h / (y1 - y0); w = round((x1 - x0) * k); pre = np.dstack([c * al[..., None], al * 255])[y0:y1, x0:x1]
    o = np.dstack([np.asarray(Image.fromarray(pre[..., i].astype('float32'), 'F').resize((w, round(h)), Image.LANCZOS)) for i in range(4)]).clip(0, 255); o = nd.gaussian_filter(o, (.42, .42, 0)); q = o[..., 3:] / 255; return o[..., :3] / np.maximum(q, .02), q[..., 0]
SPR = {}
for n, (src, a, b, fx, fy, h, r, e) in SET.items():
    c, al = cut(src, a, b); bb = box(al); off, q = fit(c, al, bb, h); lit = None
    if src == 'off': cl, all_ = cut('lit', a, b); cl = np.where(all_[..., None] > .6, cl, c); lit = fit(cl, al, bb, h)[0]           # (the SAME outline, lit)
    x0, x1, y0, y1 = bb; foot = np.nonzero(al[y1 - max(4, (y1 - y0) // 40)] > .5)[0].mean(); X = fx - (foot - x0) * h / (y1 - y0); SPR[n] = (off, lit, q, round(X), round(fy + 1 - q.shape[0]))
c, al = cut('heap'); HEAP = (*fit(c, al, box(al), 47), 0, 0); HX, HY = round(BX - HEAP[0].shape[1] / 2), 547 - HEAP[0].shape[0]
RIM = np.where(np.abs(xx - BX) < 44.4, 534.8 + 5.6 * np.sqrt(np.clip(1 - ((xx - BX) / 44.4) ** 2, 0, 1)), 0)          # the bowl's front rim: the ornaments lie behind it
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
    hc, hq = full(HEAP[0], HX, HY), full(HEAP[1], HX, HY); inb = np.clip(RIM - yy + .5, 0, 1); hq = hq * inb; low = 1 - .45 * np.clip((yy - 528) / 12, 0, 1); hollow = (np.hypot((xx - BX) / 43, (yy - 535.6) / 4.6) < 1) * inb; hollow = nd.gaussian_filter(hollow, .6) * .6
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
    pre = rs(np.dstack([col * q[..., None], q * 255])).clip(0, 255); a = pre[..., 3] / 255; c = pre[..., :3] / np.maximum(a, .02)[..., None]; z = base.copy(); m = np.zeros((HH, W)); X, Y = 1394 - w // 2, 370 - h; a = full(a, X, Y) * np.clip(1411.5 - xx, 0, 1); c = full(c, X, Y); return z * (1 - a[..., None]) + c * a[..., None], a
if __name__ == '__main__':
    op = lambda v, t: np.asarray(Image.open(f'{P}{v}-{t}.webp').convert('RGB')).astype(float)
    for t in ('morning', 'afternoon', 'evening', 'night', 'dull-afternoon', 'dull-evening'):
        z, m, solid, k = compose(op('living-e', t), GLOW.get(t, 0)); save(z, f'living-e-xmas-{t}'); zo, mo = door(op('office-n', t), GLOW.get(t, 0), k); save(zo, f'office-n-xmas-{t}'); print(t, 'light', k.round(2), flush=True)
        if t in ('night', 'dull-evening'): z, _, _, k = compose(op('living-e', t), 0); save(z, f'living-e-xmas-off-{t}'); save(door(op('office-n', t), 0, k)[0], f'office-n-xmas-off-{t}')
    for v, q in (('living-e', solid), ('office-n', mo)): Image.fromarray((q * 255).clip(0, 255).astype('uint8')).save(f'{H}/renders/xmas-{v}.png')          # (where the things themselves are: make-flash.py)
    Image.fromarray(((m > .004) * 255).astype('uint8')).save(H + '/renders/xmas-touched.png')
