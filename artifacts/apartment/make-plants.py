#!/usr/bin/env python3
"""The balcony's two plants taken apart into single, RIGID leaves (Robb: bending the picture made "liquid plants"; copies
sliding apart showed every leaf twice). From the close-ups on blue (views/leaves-1.png, -2.png: 1024 px of a square of the
picture, PLACE) to an atlas per hour (rooms/plant-<n>-<t>.webp) and rooms/plants.data.ts: each leaf's sprite, where it sits
and where it is hinged. The rest (stems) is one picture. Needs scipy + scikit-image in .venv-blender.
    make-plants.py [preview.png]"""
import json, os, sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd
from skimage.graph import MCP_Geometric
from skimage.segmentation import watershed
H = os.path.dirname(os.path.abspath(__file__)); P = H + '/../../code/public/'; T = ('morning', 'afternoon', 'evening', 'night')
PLACE = {1: (226, 530, 224), 2: (478, 506, 190)}       # x, y, side of the square in the 1536 x 1024 picture
K = .5                                                 # atlas px per close-up px
D = 1.024
# the big plant's leaves, back to front: points on each blade, and where its stalk joins it (in 1000ths)
BIG = [('C', [(300, 462), (330, 440), (285, 470)], (352, 478)), ('E', [(560, 325), (505, 360), (640, 312), (600, 300), (540, 370)], (492, 385)), ('G', [(800, 330), (900, 340), (750, 290), (695, 365), (760, 360)], (728, 345)),
       ('B', [(270, 600), (180, 690), (330, 560), (250, 530), (380, 545), (300, 500), (285, 500), (335, 505)], (372, 588)), ('A', [(230, 340), (320, 180), (420, 225), (430, 290), (130, 430), (300, 370), (350, 340), (450, 250)], (396, 345)),
       ('H', [(850, 490), (900, 560), (800, 440), (740, 503), (800, 530)], (748, 522)), ('I', [(600, 640), (650, 740), (650, 560), (530, 590), (690, 620), (620, 530), (570, 570)], (585, 612)),
       ('F', [(650, 440), (690, 500), (590, 420), (700, 430), (640, 480), (605, 455), (620, 475), (665, 495), (600, 440)], (600, 492)), ('D', [(400, 470), (455, 540), (520, 420), (390, 430), (500, 480), (430, 500), (530, 400), (367, 440), (385, 412), (372, 480), (400, 525)], (455, 425))]
def cut(n):
    k = np.asarray(Image.open(f'{H}/views/leaves-{n}.png').convert('RGB').resize((1024, 1024), Image.LANCZOS)).astype(float); r, g, b = k[..., 0], k[..., 1], k[..., 2]
    al = np.clip(1 - (b - np.maximum(r, g) - 8) / 150, 0, 1); k[..., 2] = np.minimum(b, np.minimum(r, g) * .9)
    core = nd.binary_erosion(al > .97, iterations=2); i = nd.distance_transform_edt(~core, return_distances=False, return_indices=True); edge = ~core & (nd.binary_dilation(core, iterations=6)); k[edge] = k[i[0][edge], i[1][edge]]
    l = (k @ [.3, .59, .11])[..., None]; return (l + (k - l) * (.8 if n == 1 else .68)) * (1 if n == 1 else .93), al
def split(n, k, al):
    solid = al > .5; rad = 9 if n == 1 else 6; disk = lambda q: np.hypot(*np.mgrid[-q:q + 1, -q:q + 1]) <= q + .3
    wood = (nd.gaussian_filter(k[..., 0], 2) > nd.gaussian_filter(k[..., 1], 2) * .97) & solid if n == 2 else np.zeros_like(solid)
    blade = nd.binary_opening(solid & ~wood, disk(rad)); blade = nd.binary_dilation(blade, disk(3)) & solid
    # the thin tips opening took off go back to their leaf; long thin pieces are stalks
    lab, m = nd.label(solid & ~blade, np.ones((3, 3)))
    for q, sl in enumerate(nd.find_objects(lab), 1):
        size = np.hypot(sl[0].stop - sl[0].start, sl[1].stop - sl[1].start); px = lab[sl] == q; brown = np.median(k[sl][px], 0); near = nd.binary_dilation(lab == q, iterations=2) & blade
        if near.any() and size < (52 if n == 1 else 30) and not (n == 2 and brown[0] > brown[1] * .98): blade |= lab == q
    if n == 1:
        mk = np.zeros(al.shape, int)
        for q, (_, pts, _p) in enumerate(BIG, 1):
            for x, y in pts: mk[int(y * D) - 7:int(y * D) + 8, int(x * D) - 7:int(x * D) + 8] = q
        mk[~blade] = 0; gr = nd.gaussian_gradient_magnitude(k.mean(2), 2.2); L = watershed(gr, mk, mask=blade); piv = {q: (p[0] * D, p[1] * D) for q, (_, _pt, p) in enumerate(BIG, 1)}
        return L, piv
    dist = nd.gaussian_filter(nd.distance_transform_edt(blade), 1.6); pk = (dist == nd.maximum_filter(dist, 27)) & (dist > 5); mk, m = nd.label(nd.binary_dilation(pk, iterations=2) & blade)
    gr = nd.gaussian_gradient_magnitude(k.mean(2), 1.6); L = watershed(gr / gr.max() * 30 - dist * .55, mk, mask=blade)
    # hinge: where the way up from the soil, along the wood, first comes to the leaf
    ys, xs = np.nonzero(solid & (np.arange(1024)[:, None] > np.nonzero(solid)[0].max() - 8)); way = MCP_Geometric(np.where(blade, 7., np.where(solid, 1., 90.))).find_costs([(int(ys.mean()), int(xs.mean()))])[0]; piv = {}
    for q in range(1, m + 1):
        ys, xs = np.nonzero(L == q)
        if len(ys) < 60: L[L == q] = 0; continue
        i = way[ys, xs].argmin(); piv[q] = (float(xs[i]), float(ys[i]))
    return L, piv
def build():
    data = []; prev = []
    for n in (1, 2):
        k, al = cut(n); lab, m_ = nd.label(al > .3, np.ones((3, 3))); al = np.where(nd.binary_dilation(lab == np.bincount(lab.ravel())[1:].argmax() + 1, iterations=3), al, 0)      # (no leaf floats free)
        L, piv = split(n, k, al); X, Y, side = PLACE[n]; u = side / 1024; sprites = []; rng = np.random.default_rng(3)
        if len(sys.argv) > 1:
            c = np.vstack([[0, 0, 0], rng.integers(70, 255, (L.max(), 3))])[L]; v = np.where((L > 0)[..., None], k * .45 + c * .55, k * al[..., None] + 40 * (1 - al[..., None]))
            for q, (x, y) in piv.items(): v[int(y) - 4:int(y) + 5, int(x) - 4:int(x) + 5] = (255, 0, 0)
            prev.append(v)
        order = list(piv) if n == 1 else sorted(piv, key=lambda q: (L == q).sum())
        taken = np.zeros(L.shape, bool)
        for q in order:
            m = L == q; m = m | (nd.binary_dilation(m, iterations=2) & (al < .97) & (al > .02))
            # it runs on a little way under the leaves that lie on it, or their moving would show its cut edge
            over = np.isin(L, order[order.index(q) + 1:]); reach = nd.distance_transform_edt(~(L == q), return_indices=True); under = over & (reach[0] <= (34 if n == 1 else 9)); kk = k.copy()
            soft_ = np.dstack([nd.gaussian_filter(np.where(L == q, k[..., c], 0), 5) for c in range(3)]) / np.maximum(nd.gaussian_filter((L == q).astype(float), 5), .02)[..., None]
            kk[under] = soft_[reach[1][0][under], reach[1][1][under]] * .72; m = m | under
            a = nd.gaussian_filter(m.astype(float), .7) * np.where(m & over, 1, al); ys, xs = np.nonzero(a > .02); y0, y1, x0, x1 = ys.min() - 2, ys.max() + 3, xs.min() - 2, xs.max() + 3; y0, x0 = max(0, y0), max(0, x0); taken |= L == q
            px, py = piv[q]; yy, xx = np.nonzero(L == q); vx, vy = xx.mean() - px, yy.mean() - py; ln = np.hypot(xx - px, yy - py).max(); d = np.hypot(vx, vy) + 1e-6
            sprites.append((np.dstack([kk, a * 255])[y0:y1, x0:x1], x0, y0, px, py, ln, vx / d, vy / d))
        # what stays: the stems, and between the leaves the shade there is inside a plant (so no hole opens when two part)
        seam = np.zeros(L.shape, bool)
        for ax in (0, 1): e = np.diff(L, axis=ax, append=0); seam |= (e != 0) & (L > 0) & (np.roll(L, -1, ax) > 0)
        deep = nd.distance_transform_edt(al > .5) > (26 if n == 1 else 9); shade = nd.gaussian_filter((nd.binary_dilation(seam, iterations=16 if n == 1 else 6) & deep).astype(float), 2)
        soft = np.dstack([nd.gaussian_filter(k[..., c], 9) for c in range(3)]) * .34; st = np.where(taken, 0, al); st = nd.gaussian_filter(st, .5) if n == 2 else st
        aa = np.maximum(st, shade); base = np.where((st >= shade)[..., None], k, soft); ys, xs = np.nonzero(aa > .02); y0, y1, x0, x1 = max(0, ys.min() - 2), ys.max() + 3, max(0, xs.min() - 2), xs.max() + 3
        sprites.insert(0, (np.dstack([base, aa * 255])[y0:y1, x0:x1], x0, y0, 0, 0, 0, 0, 0))
        # atlas: shelves
        small = []
        for s in sprites:
            z = s[0].copy(); z[..., :3] *= z[..., 3:] / 255; w, h = max(1, round(z.shape[1] * K)), max(1, round(z.shape[0] * K)); im = np.dstack([np.asarray(Image.fromarray(z[..., c].astype('float32'), 'F').resize((w, h), Image.LANCZOS)) for c in range(4)]); im[..., :3] /= np.maximum(im[..., 3:] / 255, .02); small.append(im)
        W = 640; x = y = sh = 0; at = [None] * len(small)
        for i in sorted(range(len(small)), key=lambda i: -small[i].shape[0]):
            h, w = small[i].shape[:2]
            if x + w + 2 > W: x = 0; y += sh + 2; sh = 0
            at[i] = (x, y); x += w + 2; sh = max(sh, h)
        A = np.zeros((y + sh, W, 4))
        for im, (ax, ay) in zip(small, at): A[ay:ay + im.shape[0], ax:ax + im.shape[1]] = im
        rows = [[*at[i], small[i].shape[1], small[i].shape[0], *[round(v, 2) for v in (X + s[1] * u, Y + s[2] * u, s[0].shape[1] * u, s[0].shape[0] * u, X + s[3] * u, Y + s[4] * u, s[5] * u, s[6], s[7])]] for i, s in enumerate(sprites)]
        ys, xs = np.nonzero(al > .5); foot = [round(X + xs[ys > ys.max() - 8].mean() * u, 1), round(Y + ys.max() * u, 1)] if n == 2 else [round(X + 500 * D * u, 1), round(Y + 712 * D * u, 1)]
        data.append({'n': n, 'foot': foot, 'tall': round((foot[1] - (Y + ys.min() * u)), 1), 'sprites': rows}); print('plant', n, len(rows) - 1, 'leaves, atlas', A.shape, 'foot', foot)
        op = lambda t: np.asarray(Image.open(f'{H}/views/living-w-{t}.png').convert('RGB')).astype(float)[556:700, 250:392]; g = op('afternoon'); on = (g[..., 1] > g[..., 2] + 25) & (g[..., 1] > g[..., 0])
        for t in T: lift = (op(t)[on].mean(0) + 1) / (g[on].mean(0) + 1); o = A.copy(); o[..., :3] *= lift; Image.fromarray(o.clip(0, 255).astype('uint8'), 'RGBA').save(f'{P}rooms/plant-{n}-{t}.webp', 'webp', quality=90, method=6, exact=True)
        full = np.zeros((1024, 1536)); q = np.asarray(Image.fromarray((al * 255).astype('uint8')).resize((side, side), Image.LANCZOS)) / 255; full[Y:Y + side, X:X + side] = q; np.save(f'{H}/renders/plant-{n}.npy', full.astype('float32'))
    with open(H + '/../../code/src/app/landing/rooms/plants.data.ts', 'w') as f:
        f.write("/* GENERATED by artifacts/apartment/make-plants.py. Per plant: `foot` of the stem and height (px of the 1536 x 1024 picture), and\n * `sprites`, back to front: [atlas x, y, w, h, place x, y, w, h, hinge x, y, length, the way it points x, y]. The first is all that is not a leaf. */\nexport interface PlantData { n: number; foot: readonly [number, number]; tall: number; sprites: readonly (readonly number[])[]; }\nexport const PLANTS: readonly PlantData[] = " + json.dumps(data, separators=(', ', ': ')).replace("], [", "],\n  [") + ";\n")
    if prev: Image.fromarray(np.hstack(prev).clip(0, 255).astype('uint8')).save(sys.argv[1])
build()
