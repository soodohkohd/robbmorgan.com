#!/usr/bin/env python3
"""views/<view>-<time>.png (the photographs, with BLANK pictures) -> code/public/rooms/<view>-<time>.webp

Lays the real files into the blank frames and book covers: image models garble text, so the certificates, covers and
photographs are never drawn by one. Each blank is FOUND in every picture (they can sit a pixel or two apart from one time
of day to the next), starting from where the 3D model says it is, and what goes in keeps the light that fell on the blank.
    .venv-blender/bin/python artifacts/apartment/finish.py [view ...]"""
import glob, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import tone, deskwood, seaview
import oneshape
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
HERE = os.path.dirname(os.path.abspath(__file__)); PUB = HERE + '/../../code/public/'
C = PUB + 'coastline/'; CERT = HERE + '/../certs/'
W, H = 1536, 1024; TOP, BOT = 79, 945          # the rows of the 1536 x 1024 picture the page shows (1670 x 941 of 1670 x 1113)
# view: (a point inside the blank, file, share of the mount's opening the picture fills; 0 = the whole blank)
FILL = {
    'office-s': [((396, 178), CERT + 'cs50p.png', .86), ((767, 178), CERT + 'cs50x.png', .86), ((1122, 178), CERT + 'calarts-ui-design.png', .86)],
    'office-n': [((856, 246), C + '04-laguna-palm-water.webp', .82)],
    'office-e': [((673, 224), PUB + 'book-covers/whispers-of-time.webp', 0), ((916, 224), PUB + 'book-covers/concordance.webp', 0)],
    'living-n': [((420, 340), C + '35-coast-palm-myles.webp', .8), ((1055, 395), C + '26-laguna-palm-ocean.webp', .8)],
    'living-s': [((640, 382), C + '12-ca-trees-sunset.webp', .8), ((1277, 382), C + '32-malibu-audibert.webp', .8),
                 ((906, 418), CERT + 'cs50p.png', .86), ((992, 418), CERT + 'cs50x.png', .86), ((1066, 418), CERT + 'calarts-ui-design.png', .86, 1.42)],
}
FILL['music-w'] = [((299 + (i % 4) * 302, 219 if i < 4 else 509), f'{HERE}/music/platinum-{i + 1}.png', 0) for i in range(8)]      # (the songs as platinum records: make-platinum.py)
FILL['music-e'] = [((759, 300), C + '11-ca-mountain-water.webp', .86)]      # (every picture in the apartment a different one, all from the Photos page. Robb. Also in through())
FILL['music-s'] = [((715, 662), HERE + '/music/sheet-1.png', 0), ((817, 662), HERE + '/music/sheet-2.png', 0)]      # (make-sheet-music.py)
FILL['bed-e'] = [((768, 290), C + '29-malibu-myles.webp', .88)]; FILL['bed-s'] = [((1025, 320), C + '22-laguna-beach-flora.webp', .82)]      # (bedroom/build.py; bed-n has Robb's map)
FILL['kitchen-n'] = [((943, 275), C + '30-malibu-shore.webp', .86)]; FILL['kitchen-s'] = [((735, 299), C + '13-cliffs-sunset.webp', .86)]      # (kitchen-room/build.py)
def through(a, v):
    """Pictures seen THROUGH a doorway: printed on their blank paper in perspective (a multiply, so what stands in front of the paper stays in front)."""
    if v == 'music-n':      # (the lamp the picture had: off the paper before the photo is printed on it, or its lower corners show beside the real one)
        a[386:414, 640:729] = a[416:421, 640:729].mean(0)[None] + np.random.default_rng(2).normal(0, .8, (28, 89, 1))
    ph = lambda f, m, ratio: _mounted(Image.open(C + f).convert('RGB'), m, ratio)
    if v == 'music-n': jobs = [(ph('35-coast-palm-myles.webp', .10, 1.6 / 2.4), [(23.4, 34.2), (29.62, 34.2), (29.62, 45.2), (23.4, 45.2)], (25.2, 29.75), None), (ph('26-laguna-palm-ocean.webp', .10, 1.5), [(40.95, 35.4), (47.75, 35.4), (47.75, 44.3), (40.95, 44.3)], (40.9, 47.75), None)]
    elif v == 'living-s': jobs = [(ph('11-ca-mountain-water.webp', .08, 1.68), [(7.2, 28.9), (16.95, 31.6), (16.95, 43.8), (7.2, 44.5)], (13.35, 17.0), None)]
    else: return
    for im, quad, (x0, x1), lamp in jobs:
        q = [(x / 100 * W, TOP + y / 100 * 866) for x, y in quad]; w, h = im.size; A, B = [], []
        for (X, Y), (u, t) in zip(q, ((0, 0), (w, 0), (w, h), (0, h))): A += [[X, Y, 1, 0, 0, 0, -u * X, -u * Y], [0, 0, 0, X, Y, 1, -t * X, -t * Y]]; B += [u, t]
        art = np.asarray(im.transform((W * 2, H * 2), Image.PERSPECTIVE, [c * k for c, k in zip(np.linalg.solve(np.array(A), np.array(B)), (.5, .5, 1, .5, .5, 1, .5, .5))], Image.BICUBIC, fillcolor=(246,) * 3).resize((W, H), Image.LANCZOS)).astype(float) / 246
        m = Image.new('L', (W * 4, H * 4)); ImageDraw.Draw(m).polygon([(X * 4, Y * 4) for X, Y in q], fill=255); m = np.asarray(m.resize((W, H), Image.LANCZOS)).astype(float) / 255; xx = np.arange(W)[None] / W * 100; yy = (np.arange(H)[:, None] - TOP) / 8.66; m = m * ((xx > x0) & (xx < x1))
        if lamp: m = m * np.clip((np.hypot((xx - lamp[0]) / lamp[2], (yy - lamp[1]) / lamp[3]) - 1) * 12, 0, 1)
        a *= 1 - m[..., None] + m[..., None] * art.clip(0, 1.02)
def _mounted(im, m, ratio):
    w, h = round(600 * ratio), 600; p = round(min(w, h) * m); o = Image.new('RGB', (w, h), (246,) * 3); o.paste(cover(im, w - 2 * p, h - 2 * p), (p, p)); return o
def from_afar(a, v):
    """The kitchen's two photographs as they are seen from the living room and, a sliver of one, through the office's door: walnut frame, mount, picture, in the
    light that lies on the wall there. (Worked out from the cameras; the image model's walls stand up to 9 px from the 3D model's.)"""
    from scipy.ndimage import gaussian_filter as G
    if v == 'living-e':
        X = lambda x, y: 768 - (x - 21) / (y - 12) * 768; Y = lambda z, y: 442 - (z - 4.6) / (y - 12) * 768
        jobs = [('30-malibu-shore.webp', 30.75, -8, (25.6, 28.8), 5.95, (1.6, 1.18), 1.5, -1), ('13-cliffs-sunset.webp', 18.25, 0, (27.86, 24.24), 5.75, (1.81, 1.335), 1.5, 1)]
    elif v == 'office-n': X = lambda x, y: 768 + (y - 4.7) / (x - 5.2) * 768; Y = lambda z, x: 336 - (z - 4.08) / (x - 5.2) * 768; jobs = [('30-malibu-shore.webp', 30.75, 0, (25.6, 28.8), 5.95, (1.6, 1.18), 1.5, 0)]
    else: return
    wall = np.dstack([G(a[..., c], 2.5) for c in range(3)])
    for f, at, dx, (y0, y1), z, (hw, hh), ratio, _ in jobs:
        def quad(e):
            u = (y1 - y0) * e / (2 * hw); p, q = (y0 + u * np.sign(1), y1 - u) if y1 > y0 else (y0 + u, y1 - u); h = hh - e
            if v == 'living-e': return [(X(at, p) + dx, Y(z + h, p)), (X(at, q) + dx, Y(z + h, q)), (X(at, q) + dx, Y(z - h, q)), (X(at, p) + dx, Y(z - h, p))]
            return [(X(at, p), Y(z + h, at)), (X(at, q), Y(z + h, at)), (X(at, q), Y(z - h, at)), (X(at, p), Y(z - h, at))]
        im = _mounted(Image.open(C + f).convert('RGB'), .11, ratio); w, h = im.size; k = 8
        def shape(p): m = Image.new('L', (W * k, H * k)); ImageDraw.Draw(m).polygon([(x * k, y * k) for x, y in p], fill=255); return np.asarray(m.resize((W, H), Image.BOX)).astype(float)[..., None] / 255
        q = quad(.09); A, B = [], []
        for (x, y), (s, t) in zip(q, ((0, 0), (w, 0), (w, h), (0, h))): A += [[x, y, 1, 0, 0, 0, -s * x, -s * y], [0, 0, 0, x, y, 1, -t * x, -t * y]]; B += [s, t]
        big = im.transform((W * 3, H * 3), Image.PERSPECTIVE, [c * j for c, j in zip(np.linalg.solve(np.array(A), np.array(B)), (1 / 3, 1 / 3, 1, 1 / 3, 1 / 3, 1, 1 / 3, 1 / 3))], Image.BICUBIC, fillcolor=(246,) * 3); art = np.asarray(big.resize((W, H), Image.LANCZOS)).astype(float) / 246
        light = wall / np.array([190., 176., 156.]) * 246; free = np.ones((H, W, 1)) if v == 'living-e' else (np.arange(W)[None, :, None] < 1412) * 1.0
        if v == 'office-n': yy, xx = np.mgrid[:H, :W]; free = free * np.clip(np.hypot(xx - 1416.5, yy - 248) - 18.6, 0, 1)[..., None]      # (behind the globe)
        shadow = G(shape(quad(-.05))[..., 0], (1.6, 1.2)); shadow = np.roll(np.roll(shadow, 1, 0), 1, 1)[..., None]; a *= 1 - .22 * shadow * free
        o, i = shape(quad(0)) * free, shape(q) * free; a[:] = a * (1 - o) + (light * np.array([.27, .17, .115])) * o; a[:] = a * (1 - i) + (light * art).clip(0, 250) * i
def blank(a, seed):
    """The blank round a point: grow out along rows and columns while it stays about as bright as its neighbourhood."""
    g = a.mean(2); x, y = seed; pads = 3
    def run(dx, dy):
        px, py = x, y; ref = g[y - pads:y + pads + 1, x - pads:x + pads + 1].mean()
        while 2 < px < W - 3 and 2 < py < H - 3:
            nx, ny = px + dx, py + dy
            v = np.median(g[ny - 2:ny + 3, nx]) if dx else np.median(g[ny, nx - 2:nx + 3])
            if v < ref * .66: break
            ref = ref * .93 + v * .07; px, py = nx, ny
        return px if dx else py
    return run(-1, 0), run(0, -1), run(1, 0), run(0, 1)
def cover(im, w, h):
    k = max(w / im.width, h / im.height); im = im.resize((max(w, round(im.width * k)), max(h, round(im.height * k))), Image.LANCZOS)
    x, y = (im.width - w) // 2, (im.height - h) // 2; return im.crop((x, y, x + w, y + h))
top = lambda v: 32 if v.startswith('office') else TOP     # the first row the page shows
DAY = {}
def steady(view, a, seed, day):
    """The blank, checked against the daytime picture: an edge more than 6 px off is light on the paper, not its edge."""
    if (view, seed) not in DAY: DAY[view, seed] = blank(day, seed)
    return tuple(p if abs(p - q) <= 6 else q for p, q in zip(blank(a, seed), DAY[view, seed]))
def lay(a, at, path, share, full=1):
    """full: how much wider the whole mount is than what shows of it (its right part behind a door jamb)."""
    x0, y0, x1, y1 = at; seen, h = x1 - x0 + 1, y1 - y0 + 1; w = round(seen * full); S = 4
    # the light on the paper: the blank itself, its embossed line smoothed away
    pad = a[y0:y1 + 1, x0:x1 + 1]; r = max(2, min(w, h) // 14)
    big = np.pad(pad, ((r * 3,) * 2, (r * 3,) * 2, (0, 0)), 'edge')
    med = Image.fromarray(big.clip(0, 255).astype('uint8')).filter(ImageFilter.MedianFilter(min(2 * (r // 2) + 1, 9))).filter(ImageFilter.GaussianBlur(r))
    lit = np.asarray(med).astype(float)[r * 3:-r * 3, r * 3:-r * 3]
    src = Image.open(path).convert('RGB')
    if share:
        k = min(w * share / src.width, h * share / src.height) if src.width / src.height < 1.9 and path.startswith(CERT) else None
        if k: pw, ph = src.width * k, src.height * k
        else: m = min(w, h) * (1 - share) / 2 * 1.35; pw, ph = w - 2 * m, h - 2 * m
        art = np.full((h * S, w * S, 3), 246, 'uint8'); im = Image.fromarray(art); d = ImageDraw.Draw(im)
        X, Y, PW, PH = round((w - pw) / 2 * S), round((h - ph) / 2 * S), round(pw * S), round(ph * S)
        d.rectangle((X - 5, Y - 5, X + PW + 4, Y + PH + 4), fill=(226, 222, 214)); d.rectangle((X - 5, Y - 5, X + PW + 4, Y - 2), fill=(196, 190, 180))   # the mount's cut edge
        im.paste(cover(src, PW, PH), (X, Y))
    else: im = cover(src, w * S, h * S)
    art = np.asarray(im.resize((w, h), Image.LANCZOS)).astype(float)[:, :seen] / 246
    a[y0:y1 + 1, x0:x1 + 1] = np.clip(art, 0, 1.03) * (lit if share else lit * .97)
    return x0, y0, x1, y1
def meet(a, v, t):
    """The office's side views stand right beside the desk photo: ease the last bit of tone at the edge they share."""
    if v not in ('office-s', 'office-n'): return
    ph = np.asarray(Image.open(f'{PUB}desk-palms-{t}.webp').convert('RGB')).astype(float); k = W / 1670; top = 172
    left = v == 'office-s'; e = ph[:, 2:12].mean(1) if left else ph[:, -12:-2].mean(1)
    rows = np.arange(941); use = (rows < 425) | (rows > 665) if left else (rows < 440) | (rows > 625)      # (not the pot, not the mug's handle)
    y = ((rows + top) * k).round().astype(int).clip(0, H - 1); mine = (a[:, -14:-2] if left else a[:, 2:14]).mean(1)[y]
    g = np.stack([np.interp(rows, rows[use], ((e[:, c] + 6) / (mine[:, c] + 6))[use]) for c in range(3)], 1).clip(.72, 1.4)
    g[620 if not left else 655:] = 1                                                               # (the desk top itself: deskwood.py)
    pad = np.pad(g, ((60, 60), (0, 0)), 'edge'); g = np.stack([np.convolve(pad[:, c], np.hanning(63) / np.hanning(63).sum(), 'same')[60:-60] for c in range(3)], 1)
    g = g.mean(1, keepdims=True) * (1 + .35 * (g.mean(0) / g.mean() - 1))      # brightness row by row, but ONE slight tint: a tint per row streaked the curtain with colour
    G = np.stack([np.interp(np.arange(H), y, g[:, c]) for c in range(3)], 1); x = np.arange(W); d = (W - 1 - x) if left else x
    f = np.clip(1 - d / 420, 0, 1); f = (f * f * (3 - 2 * f))[None, :, None]
    k = 1 + (G[:, None] - 1) * f; most = np.maximum(a.max(2, keepdims=True), 1)
    a *= np.where(k > 1, 1 + (k - 1) * np.clip((238 - most) / 110, 0, 1), k)      # (what is bright already is not pushed: a channel that clips turns orange into yellow)
# THE CERTIFICATES REHUNG (Robb's red boxes, Dec 30): the two HarvardX side by side, CalArts underneath in the middle. Each frame is
# taken off the finished picture with its shadow and hung again on the bare wall (views/wall-s-<t>.png, prompts/barewall.txt).
# In % of the view: [old left, top, width, height] -> new left, top. The same wall is seen from the living room, SMALL times the size.
HANG = [((14.3, 4.7, 23, 28.6), (24.4, 4.7)), ((38.6, 4.6, 22.7, 28.6), (52.7, 4.6)), ((62.7, 3.7, 20.6, 30.5), (39.1, 37.6))]
SMALL, FAR = .2305, (56.7, 36.4)                 # where the generated picture had its frames (the first one's own corner there; here it is at 15.7, 6.8): what is painted out
# Where the wall really is through the living room's doorway, from the two cameras (5.2 and 21 ft from it): a place u, v (% of the
# office view) on the wall is seen there at ... The picture's cabinet stands 7 rows high, so .5 is taken off. The things ON the
# cabinet stand nearer than the wall and so move differently: the plant was right, the clock 19 px and the camera 38 px too far right
# and the lamp was left out (Robb: the things on the table do not line up in the two views).
farx = lambda u: 67.38 + .24762 * (u - 50)
fary = lambda v: 43.7 + .24762 * (v - 35.1)
LAMP_S = [(587,125),(590,112),(605,103),(640,97),(660,100),(668,78),(680,69),(695,70),(706,82),(706,98),(718,112),(716,125),(735,155),(741,172),(737,188),(722,194),(712,194),(712,210),(700,245),(705,250),(700,292),(716,298),(718,318),(728,340),(731,378),(720,385),(690,387),(655,385),(642,378),(641,345),(652,322),(654,300),(668,292),(676,250),(682,242),(693,194),(660,188),(625,170),(600,150)]
LAMP_S = [(330 + x * .7995, 500 + y * .8) for x, y in LAMP_S]      # the lamp's outline in the office picture
def stand_far(a, t, moved):
    """The clock and the camera moved to their places (`moved`: what each did to the wall and wood behind it), and the lamp stood beside them."""
    from PIL import ImageDraw
    from scipy import ndimage as nd
    for sl, ratio, dx in moved: to = np.s_[sl[0], sl[1].start + dx:sl[1].stop + dx]; a[to] *= ratio
    off = Image.open(f'{PUB}rooms/office-s-{t}.webp').convert('RGB'); m = Image.new('L', (W, H)); ImageDraw.Draw(m).polygon(LAMP_S, fill=255); k = .205
    x0, y0, x1, y1 = 785, 540, 935, 825; w, h = round((x1 - x0) * k), round((y1 - y0) * k); c = np.asarray(off.crop((x0, y0, x1, y1)).resize((w, h), Image.LANCZOS)).astype(float); al = np.asarray(m.crop((x0, y0, x1, y1)).resize((w, h), Image.LANCZOS)).astype(float)[..., None] / 255
    X, Y = round(1069 - (860 - x0) * k), round(553 - (809 - y0) * k); yy, xx = np.mgrid[:H, :W]; g = {'morning': 0, 'afternoon': .1, 'evening': .3, 'night': .34}[t]
    glow = np.exp(-((xx - 1064) ** 2 / 700 + (yy - 540) ** 2 / 420)) * (xx < 1090) * g; a *= 1 + glow[..., None] * np.array([1, .72, .34])
    sh = np.exp(-((xx - 1069) / 10) ** 2 - ((yy - 553.5) / 1.6) ** 2) * .45; a *= 1 - sh[..., None]          # it stands on the wood
    a[Y:Y + h, X:X + w] = a[Y:Y + h, X:X + w] * (1 - al) + c * al
def lift_far(a):
    """Take the clock and the camera off the cabinet, leaving wall and wood; returns what each did to what is behind it."""
    out = []
    for x0, x1, y0, y1, dx in ((972, 1029, 520, 556, -19), (1058, 1089, 528, 557, -38)):
        z = a[y0:y1, x0:x1].copy(); l, r = np.median(z[:, :4], 1), np.median(z[:, -(4 if dx == -19 else 2):], 1); u = np.linspace(0, 1, x1 - x0)[None, :, None]; bg = l[:, None] * (1 - u) + r[:, None] * u
        n = x1 - x0; f = np.clip(np.minimum(np.arange(n), np.arange(n)[::-1]) / 3, 0, 1)[None, :, None] * np.clip(np.arange(y1 - y0) / 4, 0, 1)[:, None, None]; ratio = 1 + (z / np.maximum(bg, 1) - 1) * f
        a[y0:y1, x0:x1] = bg + np.random.default_rng(x0).normal(0, .7, (y1 - y0, n, 1)); out.append(((slice(y0, y1), slice(x0, x1)), ratio, dx))
    return out
def shadow(shape, x, y, w, h, t, k=1.):
    """A frame's shadow on the wall, drawn (lifted off the old picture it brought a strip of the neighbouring frame along, a dark bar
    beside each. Robb): by day from the window at the right, so to the LEFT and down; at night from the ceiling, straight down."""
    from scipy import ndimage as nd
    dx, dy, soft, dark = (0, 9, 6, .5) if t == 'night' else (-7, 6, 5.5, .42 if t != 'morning' else .3)
    def put(ox, oy, q): b = np.zeros((shape[0] + 80, shape[1] + 80)); b[round(40 + y + oy):round(40 + y + h + oy), round(40 + x + ox):round(40 + x + w + ox)] = 1; return nd.gaussian_filter(b, q)[40:-40, 40:-40]
    return 1 - np.clip(dark * put(dx * k, dy * k, max(.7, soft * k)) + .22 * put(-1 * k, 1.5 * k, max(.5, 1.8 * k)), 0, .8)
def rehang(a, t):
    from scipy import ndimage as nd
    wall = np.asarray(Image.open(f'{HERE}/views/wall-s-{t}.png').convert('RGB').resize((W, H), Image.LANCZOS)).astype(float); G = lambda z, q: np.dstack([nd.gaussian_filter(z[..., c], q) for c in range(3)]); old = a.copy()
    px = lambda b: [round(b[0] / 100 * W), round(32 + b[1] / 100 * 866), round(b[2] / 100 * W), round(b[3] / 100 * 866)]
    M = np.zeros((H, W)); pad = 26
    for o, _ in HANG: x, y, w, h = px(o); M[max(0, y - 20):y + h + pad, x - pad:x + w + pad] = 1
    # the bare wall takes the picture's own tone, from round the frames
    ring = (nd.binary_dilation(M > 0, iterations=26) & (M == 0)).astype(float); ring[:, 1290:] = 0; ring[:14] = 0; tone = (G(a * ring[..., None], 130) + 1e-4) / (G(wall * ring[..., None], 130) + 1e-4)      # (wide: a narrow one ran out half-way and left arcs)
    bare = wall * tone.clip(.7, 1.4); m = nd.gaussian_filter(nd.binary_dilation(M > 0, iterations=30).astype(float), 15, mode='nearest')[..., None]; a[:] = a * (1 - m) + bare * m; clean = a.copy(); low = G(clean, 22)
    # the lamp stands in front: what differs from the wall there, one solid piece, cut once, on the evening's picture (by day the
    # sunlit plaster round it was taken along)
    ev = np.asarray(Image.open(f'{HERE}/views/office-s-evening.png').convert('RGB').resize((W, H), Image.LANCZOS)).astype(float); ry, rx = slice(520, 700), slice(770, 960)
    z = ev[ry, rx]; ref = np.median(np.concatenate([z[:, :12], z[:, -12:]], 1), 1)[:, None]; q = np.abs(z - ref).max(2) > 34; q = nd.binary_fill_holes(nd.binary_closing(q, iterations=2)); q = nd.binary_opening(q, iterations=2); lab, k = nd.label(q); big = lab == (np.bincount(lab.ravel())[1:].argmax() + 1)
    lamp = np.zeros((H, W)); lamp[ry, rx] = nd.gaussian_filter(nd.binary_erosion(big).astype(float), .8); hung = a.copy()
    for o, (nx, ny) in HANG:
        x, y, w, h = px(o); X, Y = round(nx / 100 * W), round(32 + ny / 100 * 866); g = 22; top = min(g, y); sl = np.s_[y - top:y + h + g, x - g:x + w + g]; to = np.s_[Y - top:Y + h + g, X - g:X + w + g]
        P = old[sl]; oldlow = G(np.where(M[..., None] > 0, bare, old), 22)[sl]; lit = (low[to] / np.maximum(oldlow, 1)).clip(.55, 1.8)
        inside = np.zeros(P.shape[:2]); inside[top:top + h, g:g + w] = 1; fr = np.clip(nd.gaussian_filter(nd.binary_erosion(inside > 0, iterations=1).astype(float), .6), 0, 1)[..., None]
        sh = shadow(P.shape[:2], g, top, w, h, t)
        hung[to] = hung[to] * sh[..., None] * (1 - fr) + P * lit * fr
        L = lamp[to][..., None]; a[to] = (a[to] * sh[..., None] * (1 - fr) + P * lit * fr) * (1 - L) + old[to] * L
    np.save(f'{HERE}/renders/hung-{t}.npy', hung.astype('float32'))                 # (without the lamp, for the view from the living room, which has none)
def rehang_far(a, t):
    """The same wall through the living room's doorway."""
    from scipy import ndimage as nd
    src = np.load(f'{HERE}/renders/hung-{t}.npy').astype(float); X = lambda u: (FAR[0] + (u - 15.7) * SMALL) / 100 * W; Y = lambda v: TOP + (FAR[1] + (v - 6.8) * SMALL) / 100 * 866
    jamb = 1090; x0, x1, y0, y1 = round(X(10.2)), jamb, round(Y(1.5)), round(Y(39)); hole = np.zeros((H, W), bool); hole[y0:y1, x0:x1] = True
    # bare wall: carried across from round the hole (it is small, and smooth there)
    z = a[y0 - 12:y1 + 12, x0 - 12:x1].copy(); hz = hole[y0 - 12:y1 + 12, x0 - 12:x1]; yy = np.linspace(0, 1, y1 - y0)[:, None, None]; z[12:-12, 12:] = z[4:11, 12:].mean(0)[None] * (1 - yy) + z[-11:-4, 12:].mean(0)[None] * yy
    for _ in range(3): b = np.dstack([nd.gaussian_filter(z[..., c], 7) for c in range(3)]); z[hz] = b[hz]
    z[hz] += np.random.default_rng(4).normal(0, .8, (hz.sum(), 1)); a[y0 - 12:y1 + 12, x0 - 12:x1] = z
    edge = a[y0 - 16:y0 - 4, jamb - 1:jamb + 3].mean(0); a[y0 - 4:y1 + 4, jamb - 1:jamb + 3] = edge * (a[y0 - 4:y1 + 4, jamb - 9:jamb - 3].mean((1, 2)) / a[y0 - 16:y0 - 4, jamb - 9:jamb - 3].mean())[:, None, None]; near = a.copy()        # (a hair of the old third frame was left against the jamb)
    moved = lift_far(a); FX = lambda u: farx(u) / 100 * W; FY = lambda v: TOP + fary(v) / 100 * 866; near = a.copy()
    for o, (nx, ny) in HANG:
        sx, sy, sw, sh = nx / 100 * W, 32 + ny / 100 * 866, o[2] / 100 * W, o[3] / 100 * 866; im = Image.fromarray(src.clip(0, 255).astype('uint8')).crop((round(sx), round(sy), round(sx + sw), round(sy + sh)))
        w, h = round(sw * .24762), round(sh * .24762); p = np.asarray(im.resize((w, h), Image.LANCZOS)).astype(float); px, py = round(FX(nx)), round(FY(ny)); wallhere = near[py:py + h, px:min(px + w, jamb)].mean((0, 1)); wallsrc = src[int(sy + sh * .4):int(sy + sh * .6), int(HANG[0][1][0] / 100 * W - 60):int(HANG[0][1][0] / 100 * W - 20)].mean((0, 1)); k = (wallhere / np.maximum(wallsrc, 1)).clip(.4, 1.8); p = p * k * min(1, 226 / np.percentile((p * k).max(2), 90))
        g = 6; sl = np.s_[py - g:py + h + g, px - g:min(px + w + g, jamb)]; a[sl] *= shadow((h + 2 * g, w + 2 * g), g, g, w, h, t, .3)[:, :a[sl].shape[1], None]; v = min(w, jamb - px); a[py:py + h, px:px + v] = p[:, :v]
    stand_far(a, t, moved)
SHADE = [(186, 175), (227, 175), (228, 205), (250, 213), (283, 222), (320, 245), (350, 285), (366, 325), (370, 355), (365, 390), (350, 420), (325, 443), (300, 452), (250, 459), (180, 461), (130, 460), (100, 452), (95, 445), (75, 420), (60, 390), (55, 360), (58, 325), (75, 285), (105, 245), (135, 228), (160, 215), (186, 205)]
SHADE = [(1110 + x / 1.75, 60 + y / 1.75) for x, y in SHADE]       # the dining lamp's outline in living-n
def pendant(a, v, src):
    """The living room's dining lamp as it is seen from the other rooms: the SAME lamp, cut from that room's own finished picture (`src`: living-n-<light>),
    at its place and size from there (Robb: a glowing ball from outside, a solid shade lit from below inside). Its middle, scale, and where the jamb hides it."""
    cx, cy, k, jamb = {'music-n': (690.5, 377, .40, 0), 'office-n': (1155, 258.6, .313, 1161)}[v]
    if v == 'office-n':                 # the ball that hung there, and its glow on the wall behind, are wall now
        x = np.arange(1161, 1222); y = np.arange(192, 334); ref = a[y, 1222:1240].mean(1); f = (np.clip((1222 - x) / 40, 0, 1)[None, :] * np.clip(np.minimum(y - 191, 334 - y) / 34, 0, 1)[:, None])[..., None]; keep = a[y][:, x]
        a[192:334, 1161:1222] = keep * (1 - f) + (ref[:, None] + np.random.default_rng(1).normal(0, 1.2, (len(y), len(x), 1))) * f
    r = np.asarray(Image.open(f'{PUB}rooms/{src}.webp').convert('RGB')); x0, y0, x1, y1 = 1130, 150, 1334, 334; w, h = round((x1 - x0) * k), round((y1 - y0) * k)
    m = Image.new('L', ((x1 - x0) * 4, (y1 - y0) * 4)); ImageDraw.Draw(m).polygon([((x - x0) * 4, (y - y0) * 4) for x, y in SHADE], fill=255); m = np.asarray(m.resize((w, h), Image.LANCZOS)).astype(float)[..., None] / 255
    c = np.asarray(Image.fromarray(r[y0:y1, x0:x1]).resize((w, h), Image.LANCZOS)).astype(float); X, Y = round(cx - (1231.4 - x0) * k), round(cy - (251.4 - y0) * k); m[:, :max(0, jamb - X)] = 0
    a[Y:Y + h, X:X + w, :3] = a[Y:Y + h, X:X + w, :3] * (1 - m) + c * m
def bedroom_door(a, src):
    """music-n: the bedroom's door stands open at the far side of the living room: cut from that room's own finished picture, behind the sofa and the
    round table (what is near black or stands before the casing keeps its place)."""
    r = np.asarray(Image.open(f'{PUB}rooms/{src}.webp').convert('RGB')).astype(float); k = 9.75 / 24.05; w, h = round(296 * k), round(626 * k); c = np.asarray(Image.fromarray(r[196:822, 541:837].astype('uint8')).resize((w, h), Image.LANCZOS)).astype(float)
    X, Y = DOOR_AT; m = np.ones((h, w)); y, x = np.mgrid[Y:Y + h, X:X + w]; m *= (y < np.interp(x, SOFA[0], SOFA[1])) & (x > 479) & (x < 594) & (y > 344); m = np.clip(np.asarray(Image.fromarray((m * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(.6))) / 255., 0, 1)[..., None]; a[Y:Y + h, X:X + w, :3] = a[Y:Y + h, X:X + w, :3] * (1 - m) + c * m
DOOR_AT = (476, 343); SOFA = ([480, 523.5, 524.5, 526, 534, 547.5, 565, 580, 595], [592.5, 592.5, 591, 584, 577.5, 573.5, 572, 569.5, 567.5])
def globes(a, W0=1536):
    """office-n: the kitchen's globe (right) through the doorway are lit by day too, as they are in the kitchen: the evening's, a little whiter."""
    e = np.asarray(Image.open(f'{HERE}/views/office-n-evening.png').convert('RGB').resize((W, H), Image.LANCZOS)).astype(float) * np.array([1.06, 1.02, 1.12]); yy, xx = np.mgrid[:H, :W]
    d = np.hypot(xx - 1416.5, yy - 248) - 18.3; m = (np.clip(.5 - d, 0, 1) * (xx < 1412))[..., None]; a[:] = a * (1 - m) + np.maximum(a, e.clip(0, 250)) * m      # (the glass alone, cut by the door jamb)
def lamp_back(a, raw, t):
    """living-n: the pendant hangs in FRONT of the photo's upper right corner; the mount was laid over it (Robb)."""
    r = 3.5 if t == 'night' else 0          # (its glowing rim is a little wider)
    pts = [(1230, 200), (1160, 200), (1141.8, 250), (1141.8, 261), (1142.4, 273), (1145.4, 286.5), (1150, 299.5), (1156.5 - r / 3, 309.6), (1164 - r, 316.5), (1167.6 - r, 318.8), (1174.5 - r, 321.6), (1188, 323.2), (1209, 323.2), (1230, 322)]
    m = Image.new('L', (150 * 8, 140 * 8)); ImageDraw.Draw(m).polygon([((x - 1100) * 8, (y - 195) * 8) for x, y in pts], fill=255); m = np.asarray(m.resize((150, 140), Image.LANCZOS)).astype(float)[..., None] / 255
    a[195:335, 1100:1250] = a[195:335, 1100:1250] * (1 - m) + raw[195:335, 1100:1250] * m
def corner(a, v, t):
    """The bedroom's corners: what runs on from one side into the next (the curtains, the map) is as bright there on both. Everything meets bed-w and bed-n."""
    from scipy.ndimage import gaussian_filter1d as G1
    for w, mine, r in {'bed-n': [('bed-w', 0, 1)], 'bed-s': [('bed-w', 1, 0)], 'bed-e': [('bed-n', 0, 1)], 'kitchen-n': [('kitchen-e', 1, 0), ('kitchen-w', 0, 1)], 'kitchen-s': [('kitchen-e', 0, 1), ('kitchen-w', 1, 0)]}.get(v, []):
        b = np.asarray(Image.open(f'{PUB}rooms/{w}-{t}.webp').convert('RGB')).astype(float); e = lambda z, right: G1(np.median(z[:, -7:] if right else z[:, :7], 1), 26, axis=0); k = ((e(b, r) + 6) / (e(a, mine) + 6)).clip(.68, 1.45)
        if v.startswith('kitchen'):      # (wall and stone each by itself: smoothed over their border, the stone took the wall's gain and turned green)
            cut = {('kitchen-n', 0): 817, ('kitchen-s', 1): 717}.get((v, mine)); parts = [(0, 1024)] if cut is None else [(0, cut), (cut, 1024)]; k = np.empty((1024, 3))
            for p, q in parts:
                E = lambda z, right: G1(np.median(z[p:q, -7:] if right else z[p:q, :7], 1), 40, axis=0); g = ((E(b, r) + 4) / (E(a, mine) + 4)).clip(.5, 1.7); m = g.mean(1, keepdims=True); k[p:q] = m * (1 + (.9 if p else .4) * (g / m - 1))
        x = np.arange(1536); d = 1535 - x if mine else x; f = np.clip(1 - d / (113 if v == 'bed-e' else 170), 0, 1); f = f * f * (3 - 2 * f) if v != 'bed-e' else f ** .8; a *= 1 + (k[:, None] - 1) * f[None, :, None]
    if v in ('bed-s', 'bed-n') and t == 'evening':       # (the sunlit curtain was so bright that the hour's light turned it yellow-green)
        x = np.arange(1536); c = np.clip((x - 1290) / 30, 0, 1) if v == 'bed-s' else np.clip((240 - x) / 30, 0, 1); m = a.max(2); k = np.where(m > 150, (150 + 62 * (1 - np.exp(-(m - 150) / 62))) / np.maximum(m, 1), 1); a *= (1 + (k - 1) * c[None])[..., None]
HOURS = {}
def one_shape(v):
    """Everything stands where it does in the reference hour (oneshape.py), and the pictures are written."""
    k, r = oneshape.keep(v), HOURS[v][oneshape.ref(v)]
    for t, a in HOURS[v].items():
        if t != oneshape.ref(v): a = oneshape.fit(a, r, v, None if k is None else k.clip(0, 1), say=f'{v} {t}')
        corner(a, v, t)
        Image.fromarray(a.clip(0, 255).astype('uint8')).save(f'{PUB}rooms/{v}-{t}.webp', 'webp', quality=86, method=6)
if __name__ == '__main__':
    os.makedirs(PUB + 'rooms', exist_ok=True)
    for f in sorted(glob.glob(HERE + '/views/*.png')):
        n = os.path.basename(f)[:-4]; v = n.rsplit('-', 1)[0]
        if v in ('pan', 'balcony', 'doors', 'living-w', 'bare', 'leaves', 'wall-s', 'wall'): continue                  # (make-outside.py)
        if len(sys.argv) > 1 and v not in sys.argv[1:]: continue
        a = np.asarray(Image.open(f).convert('RGB').resize((W, H), Image.LANCZOS)).astype(float).copy()
        day = np.asarray(Image.open(f'{HERE}/views/{v}-afternoon.png').convert('RGB').resize((W, H), Image.LANCZOS)).astype(float)
        bare = a.copy(); got = [lay(a, steady(v, a, x[0], day), *x[1:]) for x in FILL.get(v, [])]
        if v == 'living-n': lamp_back(a, bare, n.rsplit('-', 1)[1])
        through(a, v)
        deskwood.lay(a, v, n.rsplit('-', 1)[1])
        from_afar(a, v)
        raw = a.copy()
        meet(a, v, n.rsplit('-', 1)[1])
        if n == 'office-n-afternoon': globes(a)
        if v == 'office-n': seaview.lay(a, raw, n.rsplit('-', 1)[1])
        if v == 'office-s': rehang(a, n.rsplit('-', 1)[1])
        if v == 'living-s': rehang_far(a, n.rsplit('-', 1)[1])
        if not v.startswith('office') and v != 'bed-n': tone.match(a, v, n.rsplit('-', 1)[1])
        if v in ('music-n', 'office-n'): pendant(a, v, 'living-n-' + n.rsplit('-', 1)[1])      # (living-n first)
        if v == 'music-n': bedroom_door(a, 'living-n-' + n.rsplit('-', 1)[1])
        assert np.isfinite(a).all(), n      # (never write a black picture over a good one)
        HOURS.setdefault(v, {})[n.rsplit('-', 1)[1]] = a.clip(0, 255)
        if len(HOURS[v]) == 4: one_shape(v)      # (the whole picture: the rows above and below the view fill the corners in a turn)
        print(n, [(round(x0 / W * 100, 1), round((y0 - top(v)) / (BOT - TOP) * 100, 1), round((x1 - x0) / W * 100, 1), round((y1 - y0) / (BOT - TOP) * 100, 1)) for x0, y0, x1, y1 in got], flush=True)
