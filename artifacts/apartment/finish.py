#!/usr/bin/env python3
"""views/<view>-<time>.png (the photographs, with BLANK pictures) -> code/public/rooms/<view>-<time>.webp

Lays the real files into the blank frames and book covers: image models garble text, so the certificates, covers and
photographs are never drawn by one. Each blank is FOUND in every picture (they can sit a pixel or two apart from one time
of day to the next), starting from where the 3D model says it is, and what goes in keeps the light that fell on the blank.
    .venv-blender/bin/python artifacts/apartment/finish.py [view ...]"""
import glob, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import deskwood, seaview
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
if __name__ == '__main__':
    os.makedirs(PUB + 'rooms', exist_ok=True)
    for f in sorted(glob.glob(HERE + '/views/*.png')):
        n = os.path.basename(f)[:-4]; v = n.rsplit('-', 1)[0]
        if len(sys.argv) > 1 and v not in sys.argv[1:]: continue
        a = np.asarray(Image.open(f).convert('RGB').resize((W, H), Image.LANCZOS)).astype(float).copy()
        day = np.asarray(Image.open(f'{HERE}/views/{v}-afternoon.png').convert('RGB').resize((W, H), Image.LANCZOS)).astype(float)
        got = [lay(a, steady(v, a, x[0], day), *x[1:]) for x in FILL.get(v, [])]
        deskwood.lay(a, v, n.rsplit('-', 1)[1])
        raw = a.copy()
        meet(a, v, n.rsplit('-', 1)[1])
        if v == 'office-n': seaview.lay(a, raw, n.rsplit('-', 1)[1])
        assert np.isfinite(a).all(), n      # (never write a black picture over a good one)
        im = Image.fromarray(a.clip(0, 255).astype('uint8'))      # whole: the rows above and below the view fill the corners in a turn
        im.save(f'{PUB}rooms/{n}.webp', 'webp', quality=86, method=6)
        print(n, [(round(x0 / W * 100, 1), round((y0 - top(v)) / (BOT - TOP) * 100, 1), round((x1 - x0) / W * 100, 1), round((y1 - y0) / (BOT - TOP) * 100, 1)) for x0, y0, x1, y1 in got], flush=True)
