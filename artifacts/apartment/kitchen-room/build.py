#!/usr/bin/env python3
"""The kitchen one can walk into, from the image model's pictures (<n|e|s|w>-<time>.png, w-key.png; prompts/kitchen-room.txt, kitchen-times.sh):
  views/kitchen-<n|e|s>-<time>.png       for finish.py (Robb's photographs, tone, one shape)
  code/public/rooms/kitchen-w-<time>.webp   the view west, finished: the living room's four photographs in their frames, its own dining lamp, the glass cut out
  (the sea, the plants, the holiday things and the sliding doors are live: rooms.ts `far`), kitchen-w-mask.png, kitchen-w-far.png (where the balcony shows)
  then: finish.py kitchen-n kitchen-e kitchen-s; make-dull.py kitchen-n,kitchen-e,kitchen-s,kitchen-w; make-flash.py finish; make-trees.py"""
import importlib.util, os, sys
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd
H = os.path.dirname(os.path.abspath(__file__)) + '/'; A = H + '../'; P = A + '../../code/public/rooms/'; sys.path.insert(0, A); import oneshape as O, tone
q = importlib.util.spec_from_file_location('finish', A + 'finish.py'); F = importlib.util.module_from_spec(q); q.loader.exec_module(F)
T = ('afternoon', 'morning', 'evening', 'night'); op = lambda n: np.asarray(Image.open(H + n).convert('RGB').resize((1536, 1024), Image.LANCZOS)).astype(float); yy, xx = np.mgrid[:1024, :1536].astype(float); G = nd.gaussian_filter
def poly(p, k=6): m = Image.new('L', (1536 * k, 1024 * k)); ImageDraw.Draw(m).polygon([(x * k, y * k) for x, y in p], fill=255); return np.asarray(m.resize((1536, 1024), Image.BOX)) / 255.
def printed(a, f, ratio, mat, quad, off=None):
    """A photograph in its mount, in perspective on blank paper: a multiply, so the light on the paper stays."""
    im = F._mounted(Image.open(F.C + f).convert('RGB'), mat, ratio); w, h = im.size; M, B = [], []
    for (X, Y), (u, t) in zip(quad, ((0, 0), (w, 0), (w, h), (0, h))): M += [[X, Y, 1, 0, 0, 0, -u * X, -u * Y], [0, 0, 0, X, Y, 1, -t * X, -t * Y]]; B += [u, t]
    c = np.linalg.solve(np.array(M, float), np.array(B, float)); art = np.asarray(im.transform((3072, 2048), Image.PERSPECTIVE, [z * k for z, k in zip(c, (.5, .5, 1, .5, .5, 1, .5, .5))], Image.BICUBIC, fillcolor=(246,) * 3).resize((1536, 1024), Image.LANCZOS)).astype(float) / 246
    m = poly(quad) * (1 if off is None else 1 - off); return a * (1 - m[..., None] + m[..., None] * art.clip(0, 1.02))
BOWL = [(420 + (u - 750) / 1.8, 650 + v / 1.8) for u, v in ((822, 150), (835, 120), (870, 95), (930, 72), (1000, 56), (1080, 49), (1160, 48), (1250, 55), (1330, 68), (1395, 92), (1430, 115), (1436, 145), (1432, 190), (1415, 235), (1385, 285), (1340, 330), (1290, 365), (1230, 388), (1150, 400), (1080, 403), (1020, 397), (960, 378), (910, 345), (870, 300), (840, 250), (826, 200))]
def patchwork(a, day):
    """The bowl is the patchwork one of living-e (Robb: things on the counter must be the same from both sides): w-bowl.png, in the light the hour puts on the old bowl."""
    n, m = op('w-bowl.png'), poly(BOWL); on = nd.binary_erosion(m > .9, iterations=9).astype(float); w = G(on, 9) + 1e-3; k = np.dstack([G(np.where(on > 0, a[..., c] / np.maximum(day[..., c], 4), 0), 9) / w for c in range(3)]); l = np.maximum(k @ np.array([.45, .45, .10]), 1e-3); k = l[..., None] * (1 + .45 * (k / l[..., None] - 1).clip(-.5, .35)); return a * (1 - m[..., None]) + (n * k) * m[..., None]
FRAMES = [('12-ca-trees-sunset.webp', 1.5 / 2.2, .11, [(26.3, 312.3), (133.7, 331.2), (133, 486.3), (27, 494.3)]), ('32-malibu-audibert.webp', 1.6 / 2.4, .11, [(288.4, 353.6), (334.6, 362), (333.9, 476.8), (289.1, 480.3)]),
    ('35-coast-palm-myles.webp', 1.6 / 2.4, .11, [(1011.5, 361), (1038.9, 352), (1038.9, 482.6), (1012.3, 478.8)]), ('26-laguna-palm-ocean.webp', 1.5, .11, [(1168.1, 327.1), (1320.9, 281.5), (1321.6, 498.9), (1168.9, 484.8)])]
LAMP = (1057.2, 295.5, .70)                         # the dining lamp: its middle, and its size against living-n's
PANES = [[(432, 299.5), (511, 299.5), (511, 592), (432, 592)], [(523.5, 299.5), (825, 299.5), (825, 593.5), (523.5, 593.5)], [(836, 299.5), (913, 299.5), (913, 514), (905, 538), (848, 540.5), (846, 560), (855, 577), (836, 588)]]
# where a line runs on from one side into the next it does so at the same height (in a turn both are seen): side, how far in it eases off, (row here, row there)
JOIN = {'n': [(0, 382, [(0, 0), (690, 690), (807, 817), (1024, 1034)]), (1, 150, [(0, 0), (560, 560), (778, 781.5), (1024, 1027)])], 's': [(1, 211, [(0, 12), (113, 126), (205, 205), (1024, 1024)]), (1, 482, [(0, 0), (690, 690), (721, 717), (1024, 1020)])]}
def joined(a, v):
    dy = np.zeros((1024, 1536)); r = np.arange(1024.)
    for right, far, p in JOIN.get(v, []): here, there = zip(*p); d = np.interp(r, there, here) - r; x = np.arange(1536.); w = np.clip(1 - (1535 - x if right else x) / far, 0, 1); dy += d[:, None] * w[None]
    return a if not dy.any() else np.dstack([nd.map_coordinates(a[..., c], (yy + dy, xx), order=3, mode='nearest') for c in range(3)]).clip(0, 255)
if __name__ == '__main__':
    for v in 'nes':
        for t in T: Image.fromarray(joined(op(f'{v}-{t}.png'), v).round().astype('uint8')).save(f'{A}views/kitchen-{v}-{t}.png')
    if sys.argv[1:] == ['sides']: sys.exit()
    day, key = op('w-afternoon.png'), op('w-key.png'); mag = np.clip((np.minimum(key[..., 0], key[..., 2]) - key[..., 1]) / 210, 0, 1); zone = np.zeros((1024, 1536)); zone[296:582, 428:916] = zone[330:532, 160:245] = zone[385:512, 1100:1130] = 1
    e = lambda z: np.hypot(nd.sobel(z, 0), nd.sobel(z, 1))[300:580, 430:912]; sea = np.clip((day[..., 2] - day[..., 0] - 10) / 40, 0, 1); a0 = e(np.minimum(sea, 1)); best = max((float((np.roll(np.roll(e(mag), dy, 0), dx, 1) * a0).sum()), dy, dx) for dy in range(-5, 6) for dx in range(-9, 10)); print('glass shift', best[1:])
    mag = np.roll(np.roll(mag, best[1], 0), best[2], 1) * zone; al = 1 - np.clip((mag - .06) / .82, 0, 1)
    def nopost(z):       # the two meeting stiles of the sliding doors are the page's own (they slide): behind them the balcony runs on
        c0, c1 = z[:, 660:664].mean(1), z[:, 682:686].mean(1); w = np.clip((np.arange(662, 684) - 663.5) / 19, 0, 1); on = ((np.arange(1024) > 299.5) & (np.arange(1024) < 593.5)); f = c0[:, None] * (1 - w.reshape(1, -1, *[1] * (z.ndim - 2))) + c1[:, None] * w.reshape(1, -1, *[1] * (z.ndim - 2)); z[on, 662:684] = f[on]; return z
    al = nopost(al); far = np.maximum.reduce([poly(p) for p in PANES])
    see = nd.binary_erosion(al > .97, iterations=2).astype(float); lampbox = np.clip(1.25 - np.hypot((xx - LAMP[0]) / 66, (yy - LAMP[1]) / 60), 0, .25) / .25
    for t in T:
        a = day.copy() if t == 'afternoon' else O.fit(op(f'w-{t}.png'), day, 'kitchen-w', None, see, say='kitchen-w ' + t)
        a = nopost(patchwork(a, day))
        # what is half glass (cables, edges) carries no colour of the painted sky: taken out again
        gone = (al < .04).astype(float); sky = np.dstack([G(a[..., c] * gone, 5) for c in range(3)]) / np.maximum(G(gone, 5), 1e-3)[..., None]; solid = (al > .985).astype(float); near = np.dstack([G(a[..., c] * solid, 2.2) for c in range(3)]) / np.maximum(G(solid, 2.2), 1e-3)[..., None]
        un = (a - (1 - al[..., None]) * sky) / np.maximum(al, .3)[..., None]; un = un.clip(0, near.max(2, keepdims=True) * 1.1 + 12); a = np.where((al > .985)[..., None], a, np.where((G(gone, 5) > .01)[..., None], un, near))
        for f, r, m, quad in FRAMES: a = printed(a, f, r, m, quad, lampbox if quad[0][0] in (1011.5,) else None)
        a = tone.match(a, 'kitchen-w', t)
        r = np.asarray(Image.open(f'{P}living-n-{t}.webp').convert('RGB')); x0, y0, x1, y1 = 1130, 150, 1334, 334; cx, cy, k = LAMP; w, h = round((x1 - x0) * k), round((y1 - y0) * k)      # (the living room's own lamp, as in finish.py pendant)
        m = Image.new('L', ((x1 - x0) * 4, (y1 - y0) * 4)); ImageDraw.Draw(m).polygon([((x - x0) * 4, (y - y0) * 4) for x, y in F.SHADE], fill=255); m = np.asarray(m.resize((w, h), Image.LANCZOS)).astype(float)[..., None] / 255; c = np.asarray(Image.fromarray(r[y0:y1, x0:x1]).resize((w, h), Image.LANCZOS)).astype(float); X, Y = round(cx - (1231.4 - x0) * k), round(cy - (251.4 - y0) * k)
        a[Y:Y + h, X:X + w] = a[Y:Y + h, X:X + w] * (1 - m) + c * m
        assert np.isfinite(a).all(), t      # (never write a black picture over a good one)
        Image.fromarray(np.dstack([a, al * 255]).clip(0, 255).round().astype('uint8'), 'RGBA').save(f'{P}kitchen-w-{t}.webp', 'webp', quality=88, method=6)
        print(t, 'post', day[400:500, 669:677].mean((0, 1)).round() if t == 'afternoon' else op(f'w-{t}.png')[400:500, 669:677].mean((0, 1)).round(), flush=True)
    def mask(z, n, s=1): i = Image.new('RGBA', (1536, 1024), (255, 255, 255, 0)); i.putalpha(Image.fromarray((z * 255).clip(0, 255).round().astype('uint8'))); i.resize((1536 // s, 1024 // s), Image.LANCZOS).save(P + n, optimize=True)
    mask(al, 'kitchen-w-mask.png', 2); mask(far, 'kitchen-w-far.png')
