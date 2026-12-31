#!/usr/bin/env python3
"""The bedroom, from the image model's pictures (bed-<n|e|s|w>-<time>.png, living-n-open-<time>.png; prompts/bedroom*.{txt,sh}) to what finish.py lays the
photographs in:  views/bed-<n|e|s>-<time>.png (every hour in the afternoon's shape, Robb's map on its wall), views/living-n-<time>.png with the bedroom's
door OPEN (the closed ones are kept in closed/), and, finished, code/public/rooms/bed-w-<time>.webp with its glass cut out + bed-w-mask.png.
  then: finish.py living-n bed-n bed-e bed-s; finish.py music-n; make-dull.py living-n; make-dull.py bed-n,bed-e,bed-s,bed-w,music-n; make-flash.py finish"""
import importlib.util, os, shutil, sys, numpy as np
from PIL import Image
from scipy import ndimage as nd
H = os.path.dirname(os.path.abspath(__file__)) + '/'; A = H + '../'; P = A + '../../code/public/rooms/'; sys.path.insert(0, A); import oneshape as O, tone
q = importlib.util.spec_from_file_location('wm', H + 'wall-map.py'); WM = importlib.util.module_from_spec(q); q.loader.exec_module(WM); op, G, yy, xx = WM.op, nd.gaussian_filter, WM.yy, WM.xx
T = ('afternoon', 'morning', 'evening', 'night'); save = lambda a, f: Image.fromarray(a.clip(0, 255).round().astype('uint8')).save(f)
if not os.path.exists(H + 'map-clean.png'): WM.clean()
M = Image.open(H + 'map-clean.png').convert('RGB'); big = np.asarray(M.resize((WM.WW, WM.HH), Image.LANCZOS)).astype(float)
q = importlib.util.spec_from_file_location('doors', H + 'doors.py'); DO = importlib.util.module_from_spec(q); q.loader.exec_module(DO)      # (the bath's and closet's doors, wider)
look = lambda u, v, a=big: np.dstack([nd.map_coordinates(a[..., c], (v, u), order=1, mode='nearest') for c in range(3)])
day = {v: op(f'bed-{v}-afternoon.png') for v in 'nesw'}; front = WM.front(day['n']); os.makedirs(H + 'closed', exist_ok=True)
# the wall as the living room sees it through the door: 24.75 ft off, from (21, 12); on the map's own px
Y = 12 + (xx - 768) / 768 * 24.75; Z = 4.6 - (yy - 442.4) / 768 * 24.75; farmap = np.asarray(M.resize((WM.WW // 3, WM.HH // 3), Image.LANCZOS)).astype(float); far = look((768 + (Y - 5.7) / 7.25 * 768 - WM.X0) / 3, (442.4 - (Z - 4.6) / 7.25 * 768 - WM.Y0) / 3, farmap)
ln = op('living-n-open-afternoon.png'); r = ln + 1
# all of the wall that shows through the door, down to the dresser, the bed and its cushion (Robb: "all the way down the wall"), traced; the leaves by colour
def poly(*pts, k=8):
    from PIL import ImageDraw
    x0, y0, x1, y1 = 560, 290, 820, 560; m = Image.new('L', ((x1 - x0) * k, (y1 - y0) * k)); ImageDraw.Draw(m).polygon([((x - x0) * k, (y - y0) * k) for x, y in pts], fill=255); z = np.zeros((1024, 1536)); z[y0:y1, x0:x1] = np.asarray(m.resize((x1 - x0, y1 - y0), Image.BOX)) / 255.; return z
farwall = poly((578.4, 305.6), (803.4, 305.6), (803.4, 498.6), (798, 502), (794, 507), (791.6, 514.4), (784, 514.6), (778, 516.8), (773.6, 523.6), (771.5, 531), (771.6, 540.4), (740, 541.2), (704.8, 540.6), (704.6, 501), (702.6, 499.2), (578.4, 499.2))
pot = poly((672.8, 479.4), (692.6, 479.4), (691.2, 500), (674.6, 500)); bowl = poly((624.8, 488.6), (640, 489.4), (656.6, 489), (655.4, 494), (648.5, 500), (631.5, 500), (626.6, 495))
lum = ln @ [.3, .59, .11]; leaf = np.maximum(np.clip((1.24 - r[..., 0] / r[..., 1]) / .07, 0, 1), np.clip((np.median(lum[462:482, 696:704]) * .86 - lum) / 8, 0, 1)) * poly((674.5, 480), (676, 473), (676, 469.5), (680, 469.5), (684, 467.6), (688.5, 468.6), (691.5, 471.5), (693, 475), (691.4, 480))
farwall = farwall * (1 - pot) * (1 - bowl) * (1 - leaf)
for t in T:
    a = {v: day[v] if t == 'afternoon' else O.fit(op(f'bed-{v}-{t}.png'), day[v], 'bed-' + v, say=f'bed-{v} {t}') for v in 'nes'}
    n, e = tone.match(a['n'].copy(), 'bed-n', t), DO.widen(a['e']); plain = np.median(n[150:420, 900:1200].reshape(-1, 3), 0)
    art = np.zeros((1024, 1536, 3)); art[:WM.Y0 + WM.HH, WM.X0:] = big[-WM.Y0:, :1536 - WM.X0]; save(WM.printed(n, front, art, plain, np.ones((1024, 1536))), f'{A}views/bed-n-{t}.png')
    k = 768 / (768. - np.minimum(xx, 760)); base = 442.4 + (885 - 442.4) / k; on = np.clip(113 - xx + .5, 0, 1) * np.clip(base - yy + .5, 0, 1); w = np.median(e[150:350, 20:95].reshape(-1, 3), 0)
    save(WM.printed(e, np.zeros(on.shape), look(768 + 768 * k - WM.X0, 442.4 + (yy - 442.4) * k - WM.Y0), w, on), f'{A}views/bed-e-{t}.png'); save(a['s'], f'{A}views/bed-s-{t}.png')
    # the living room's wall, its bedroom door open: only what is inside the casing's outer edge is new
    shut, f = f'{H}closed/living-n-{t}.png', f'{A}views/living-n-{t}.png'
    if not os.path.exists(shut): shutil.copy(f, shut)
    c, o = op('closed/living-n-' + t + '.png'), op(f'living-n-open-{t}.png'); o = o if t == 'afternoon' else O.fit(o, ln, 'living-n', say='door ' + t)
    m = np.clip(np.minimum.reduce([xx - 552, 826 - xx, yy - 199]) / 5, 0, 1) * np.clip((818 - yy) / 16, 0, 1); ring = (xx > 520) & (xx < 545) & (yy > 220) & (yy < 520) | (xx > 838) & (xx < 870) & (yy > 220) & (yy < 520); g = (np.median(c[ring], 0) / np.median(o[ring], 0)).clip(.75, 1.33); print('door', t, g.round(2)); o = o * g
    w = np.median(o[340:430, 620:780].reshape(-1, 3), 0); o = WM.printed(o, 1 - farwall, far, w, np.ones((1024, 1536))); save(c * (1 - m[..., None]) + o * m[..., None], f)
# the ocean window: only the room round it; what is outside is live
key = op('bed-w-key.png'); mag = np.clip((np.minimum(key[..., 0], key[..., 2]) - key[..., 1]) / 200, 0, 1); hole = nd.binary_fill_holes(nd.binary_opening(mag > .55, iterations=2)); lab, c = nd.label(hole); size = nd.sum(hole, lab, range(1, c + 1)); hole = np.isin(lab, 1 + np.flatnonzero(size > 20000)); soft = np.where(nd.binary_dilation(hole, iterations=3), mag, 0); soft[nd.binary_erosion(hole, iterations=2)] = 1
e = lambda z: np.abs(np.diff(z, axis=1))[210:760, 280:1320]; B = e(day['w'].mean(2)); best = max(((np.roll(np.roll(e(np.pad(soft, 0)), dy, 0), dx, 1) * B).sum(), dy, dx) for dy in range(-4, 5) for dx in range(-4, 5)); print('glass shift', best[1:], [tuple(int(v) for v in (np.where(lab == i + 1)[1].min(), np.where(lab == i + 1)[0].min(), np.where(lab == i + 1)[1].max(), np.where(lab == i + 1)[0].max())) for i in np.flatnonzero(size > 20000)])
al = 1 - np.clip((soft - .08) / .8, 0, 1); 
for i in np.flatnonzero(size > 20000):                       # (the glass ends in one straight line at its foot: the key left dashes there)
    q = lab == i + 1; x0, x1 = np.where(q)[1].min() + 3, np.where(q)[1].max() - 3; y1 = np.median([np.where(q[:, x])[0].max() for x in range(x0, x1)]) + 1.5; al[715:760, x0:x1] = np.clip(yy[715:760, x0:x1] - y1 + .5, 0, 1)
seen = nd.binary_erosion(al > .97, iterations=3).astype(float); solid = nd.binary_erosion(al > .97, iterations=2).astype(float)
for t in T:
    a = day['w'] if t == 'afternoon' else O.fit(op(f'bed-w-{t}.png'), day['w'], 'bed-w', O.keep('bed-w'), seen, say='bed-w ' + t); dn = G(solid, 1.6); near = np.dstack([G(a[..., c] * solid, 1.6) for c in range(3)]) / np.maximum(dn, 1e-4)[..., None]; a = np.where((solid > 0)[..., None], a, near)
    a = tone.match(a, 'bed-w', t); Image.fromarray(np.dstack([a, al * 255]).clip(0, 255).astype('uint8'), 'RGBA').save(f'{P}bed-w-{t}.webp', 'webp', quality=88, method=6)
z = Image.new('RGBA', (1536, 1024), (255, 255, 255, 0)); z.putalpha(Image.fromarray((al * 255).astype('uint8'))); z.resize((768, 512), Image.LANCZOS).save(P + 'bed-w-mask.png', optimize=True)
