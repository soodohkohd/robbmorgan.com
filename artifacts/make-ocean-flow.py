#!/usr/bin/python3
"""Assets for the flowing open ocean in the middle / right windows
(code/src/app/landing/ocean-flow/): the real water of each scene, drifting
right -> left toward the shore in a small WebGL layer.

For every time of day:
  code/public/ocean/water-<time>.webp   the ocean region of the scene with
      everything that is NOT water (palm trunks, the window post, the small
      palms, the land) painted out row by row with mirrored water from either
      side, so the layer can sample a few px past any edge and still get water
  code/public/ocean/mask-<time>.png     where the layer shows (alpha): open
      water only, soft-edged; the three tall trunks are INCLUDED (they are
      their own swaying layers above, and the clean plate under them is a
      still fill); at night the moon's glitter path is left out (it has its
      own live layer, night-sky).

The box (scene px) is printed and must match BOX in ocean-flow.ts.
Rerun if a desk-scene image changes.   usage: make-ocean-flow.py [--preview DIR]
"""
import os, sys
from PIL import Image, ImageFilter
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BOX = (1076, 244, 1670, 476)          # x0, y0, x1, y1 (scene px)
MOON_AT = (1440, 188)                 # where night/moon-path.png sits (make-night-sky.py MOON_BOX)
SHORE_RANGE = 170                     # px of shore distance stored in the mask's G channel (= SHORE_RANGE in ocean-flow.ts)
CREST_SLOPE = 0.15                    # least slope of the wave fronts (px down per px right), as the photo's crests lie
FOAM_ZONE = 110                       # px from the shore line: the photo's foam lines inside it come and go with the waves
INSET = 9                             # px: see the mask's B channel
HORIZON = 256                         # the sea starts here (same in every scene)
TRUNKS = [                            # as in make-palm-plates.py
    [(1124, 172), (1121, 210), (1116.5, 250), (1111.5, 300), (1103.5, 352), (1102, 360)],
    [(1276.5, 186), (1272, 220), (1265.5, 260), (1261, 300), (1257, 340), (1255, 360), (1254, 380), (1252, 410), (1251, 432)],
    [(1374, 248), (1371, 260), (1367.5, 280), (1363, 300), (1359, 320), (1355.5, 340), (1351.5, 360), (1347, 380), (1343, 400), (1341, 412)],
]

def grow(m, r):  return np.asarray(Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(2 * r + 1))) > 0
def shrink(m, r): return np.asarray(Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(2 * r + 1))) > 0

def gblur(a, sigma):
    """Gaussian blur of a float array (Pillow cannot blur float images)."""
    r = int(sigma * 3); k = np.exp(-0.5 * (np.arange(-r, r + 1) / sigma) ** 2); k /= k.sum()
    a = np.apply_along_axis(lambda v: np.convolve(np.pad(v, r, mode='edge'), k, mode='valid'), 1, a)
    return np.apply_along_axis(lambda v: np.convolve(np.pad(v, r, mode='edge'), k, mode='valid'), 0, a)

def water_mask():
    """Open water, from the mid-day scene (the clearest blue); the scenes are
    one picture regraded, so the same outline serves all four."""
    x0, y0, x1, y1 = BOX
    a = np.asarray(Image.open(os.path.join(ROOT, 'code', 'public', 'desk-scene-afternoon.webp')).convert('RGB').crop(BOX)).astype(int)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    lum = (r * 3 + g * 6 + b) // 10
    blue = (b > r + 22) & (b > g + 2)
    foam = (lum > 150) & (r - b < 14) & (r - b > -70)                 # white water, only counted right next to blue
    # the wash on the beach is a broad white band: take it in step by step
    # from the blue water (white foam only; the sand is warm, r well over b)
    w = blue
    for _ in range(10):
        w = w | (foam & grow(w, 3))
    w[:HORIZON - y0] = False
    w = shrink(grow(w, 2), 2)                              # close pinholes
    # ... but never over something DARK: the thin stems of the small palms
    # are 2-3 px wide, were closed over as pinholes, and the water was drawn
    # across them (a pale streak where the stem should be)
    w &= ~grow((lum < 125) & ~blue, 1)
    w = grow(shrink(w, 2), 2)                              # drop specks and hairlines
    # keep the big connected sheet(s) only (flood from the top row of sea)
    # (the flood may cross the tall trunks: the channel of water between palm
    # 3's trunk and the window post is cut off from the sea by the trunk, was
    # left out, and nothing moved there)
    wb = w | trunk_cols(12)
    from collections import deque
    seen = np.zeros_like(w); q = deque()
    for xx in range(w.shape[1]):
        yy = HORIZON - y0 + 4
        if wb[yy, xx]: seen[yy, xx] = True; q.append((yy, xx))
    while q:
        yy, xx = q.popleft()
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            ny, nx = yy + dy, xx + dx
            if 0 <= ny < w.shape[0] and 0 <= nx < w.shape[1] and wb[ny, nx] and not seen[ny, nx]:
                seen[ny, nx] = True; q.append((ny, nx))
    w = seen & w
    # fill small islands inside the sea that are not dark (greenish water the
    # colour test missed): left as holes they were still patches in moving water
    inv = ~w; lab = np.zeros(w.shape, int); n = 0
    for sy, sx in zip(*np.nonzero(inv)):
        if lab[sy, sx]: continue
        n += 1; lab[sy, sx] = n; q = deque([(sy, sx)]); cells = [(sy, sx)]; edge_hit = False
        while q:
            yy, xx = q.popleft()
            for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                ny, nx = yy + dy, xx + dx
                if not (0 <= ny < w.shape[0] and 0 <= nx < w.shape[1]): edge_hit = True; continue
                if inv[ny, nx] and not lab[ny, nx]: lab[ny, nx] = n; q.append((ny, nx)); cells.append((ny, nx))
        if not edge_hit and len(cells) < 260:
            ys_, xs_ = zip(*cells)
            if lum[ys_, xs_].mean() > 105 and min(ys_) > HORIZON - y0: w[ys_, xs_] = True
    return w

def trunk_cols(half=12, foot=-4):
    x0, y0, x1, y1 = BOX
    yy, xx = np.mgrid[y0:y1, x0:x1]
    t = np.zeros(yy.shape, bool)
    for pts in TRUNKS:
        ys = np.array([p[1] for p in pts]); xs = np.array([p[0] for p in pts])
        t |= (np.abs(xx - np.interp(yy, ys, xs)) <= half) & (yy <= ys[-1] + foot)      # stop short of the trunk layer's foot: below it the trunk is the still scene, and water drawn there showed as a pale bar across it
    return t

def paint_out(a, keep):
    """Rows: every run of non-water is filled with the water beside it,
    MIRRORED across the run's edges (left half from the left, right half
    from the right, cross-faded in the middle), so it has real texture.
    Rows with no water at all take the row above."""
    out = a.copy(); H, W = keep.shape
    for y in range(H):
        k = keep[y]
        if not k.any():
            if y: out[y] = out[y - 1]
            continue
        x = 0
        while x < W:
            if k[x]: x += 1; continue
            s = x
            while x < W and not k[x]: x += 1
            e = x                                           # hole is [s, e)
            n = e - s
            idx = np.arange(n)
            L = np.clip(s - 1 - idx, 0, W - 1); R = np.clip(e + (n - 1 - idx), 0, W - 1)
            hasL = s > 0; hasR = e < W
            # walk the mirror back if it runs into another hole
            Lok = hasL & k[L]; Rok = hasR & k[R]
            cl = np.where(Lok[:, None], out[y, L], out[y, s - 1] if hasL else 0)
            cr = np.where(Rok[:, None], out[y, R], out[y, min(e, W - 1)] if hasR else 0)
            if hasL and hasR:
                t = (idx + 0.5) / n
                t = (t * t * (3 - 2 * t))[:, None]
                out[y, s:e] = cl * (1 - t) + cr * t
            elif hasL: out[y, s:e] = cl
            else: out[y, s:e] = cr
    return out

def main():
    prev = sys.argv[sys.argv.index('--preview') + 1] if '--preview' in sys.argv else None
    x0, y0, x1, y1 = BOX
    water = water_mask()
    # FRONT MATTE (0..1): how much of each pixel is NOT water (palm, trunk,
    # post, land). ONE soft matte decides everything: the ocean layer shows
    # through (1 - matte), and the palm layers above it (the small crowns,
    # the trunk segments) are cut by the same matte. So moving water meets
    # every palm exactly, with no ring of still water round it (that ring
    # kept its white foam while the water beside it went blue) and no block
    # of water drawn over the land. In the 2-px band along the boundary the
    # matte is solved from colour: where the pixel sits between the water's
    # colour and the palm's colour nearby.
    raw = np.asarray(Image.open(os.path.join(ROOT, 'code', 'public', 'desk-scene-afternoon.webp')).convert('RGB').crop(BOX)).astype(np.float64)
    nonw = ~water
    cfg, cbg = shrink(nonw, 2).astype(np.float64), shrink(water, 2).astype(np.float64)
    dfg, dbg = gblur(cfg, 3), gblur(cbg, 3)
    fg = np.dstack([gblur(raw[..., c] * cfg, 3) for c in range(3)]) / np.maximum(dfg, 1e-3)[..., None]
    bg = np.dstack([gblur(raw[..., c] * cbg, 3) for c in range(3)]) / np.maximum(dbg, 1e-3)[..., None]
    v = fg - bg
    solved = np.clip(((raw - bg) * v).sum(2) / np.maximum((v * v).sum(2), 1.0), 0, 1)
    matte = np.where(cfg > 0, 1.0, np.where(cbg > 0, 0.0, np.where((dfg > 0.02) & (dbg > 0.02), solved, nonw.astype(np.float64))))
    # (only the trunk's own middle is forced, and beyond it only DARK pixels: a
    # wider solid core took a rim of the photo's still foam with it, which
    # stayed white beside the trunk while the water round it went blue)
    matte = np.maximum(matte, trunk_cols(3, 6) | (trunk_cols(8, 6) & (raw.sum(2) / 3 < 135)))            # the trunks' cores are palm whatever their colour (a pale highlight on trunk 3 was taken for foam)
    matte[:HORIZON - y0 + 2] = 1.0
    matte = np.clip(gblur(matte, 0.5), 0, 1)
    # the tall trunks sway as their own layers, so the water runs UNDER them:
    # but only where there is water on BOTH sides of the trunk on that row
    # (taken wider than that, a column of water was drawn over the land
    # beside the trunk's foot: a visible block)
    left = np.zeros_like(water); right = np.zeros_like(water)
    for d in range(1, 44):
        left[:, d:] |= water[:, :-d]; right[:, :-d] |= water[:, d:]
    trunks = trunk_cols(9) & left & right                  # (just the trunk itself: wider, the fill under it showed as a pale block either side)
    show = np.maximum(1.0 - matte, gblur(trunks.astype(np.float64), 1.0) * (trunks | water))
    show[:HORIZON - y0] = 0
    # the water's edge: the lowest water row in each column; columns hidden
    # by a palm, the post or a trunk take the deepest edge nearby (running
    # max), then the curve is smoothed
    H_, W_ = water.shape
    ys = np.where(water.any(0), H_ - 1 - np.argmax(water[::-1], 0), 0).astype(float)
    edge = np.array([ys[max(0, x - 30):x + 31].max() for x in range(W_)])
    k = np.exp(-0.5 * (np.arange(-40, 41) / 14.0) ** 2); k /= k.sum()
    edge = np.convolve(np.pad(edge, 40, mode='edge'), k, mode='valid')
    # ... and replaced by a gentle curve fitted through it: waves come in as
    # long, nearly straight lines; following every dip of the traced edge
    # made each crest an S-shaped ribbon (looked drawn)
    xs_ = np.arange(W_)
    # A STRAIGHT line (degree 1): every crest in the photo runs down to the
    # right at about the same slope, so the fronts must too. A quadratic
    # flattened and turned back up on the right, and waves there came in
    # tilted the opposite way to the photo's own (Robb caught it).
    fit = np.polyfit(xs_, edge, 1)
    fit[0] = max(fit[0], CREST_SLOPE)
    # the line lies along the LOWEST of the water's edge: any water below it
    # has distance 0, which the layer drew as one flat block of foam
    fit[1] = np.percentile(edge - fit[0] * xs_, 97)
    edge = np.polyval(fit, xs_)
    print('front slope', round(float(fit[0]), 3))
    shore = np.clip((edge[None, :] - np.arange(H_)[:, None]) / SHORE_RANGE, 0, 1) * 255
    print('shore edge (scene y) at x', [(x0 + x, round(y0 + edge[x])) for x in range(0, W_, 99)])
    def build_tex(a):
        tex = paint_out(a, shrink(water, 2))               # (3 px in: the soft dark fringe of a trunk or the post must not be mirrored into the fill)
        return tex
    # the photo's foam: bright, colourless water within FOAM_ZONE px of the shore line (mid-day scene)
    # (measured on the FILLED water, so foam carried in under a trunk counts too)
    aft = build_tex(np.asarray(Image.open(os.path.join(ROOT, 'code', 'public', 'desk-scene-afternoon.webp')).convert('RGB').crop(BOX)).astype(np.float64))
    lum_ = aft.sum(2) / 3
    white = np.clip((lum_ - 138) / 45, 0, 1) * np.clip((84 - (aft[..., 2] - aft[..., 0])) / 40, 0, 1)
    foam_w = white * (shore < FOAM_ZONE / SHORE_RANGE * 255) * (np.arange(H_)[:, None] > HORIZON - y0 + 20)
    foam_w = gblur(foam_w, 1.2)
    foam_w = np.clip(gblur(foam_w, 1.0), 0, 1)
    out_dir = os.path.join(ROOT, 'code', 'public', 'ocean')
    os.makedirs(out_dir, exist_ok=True)
    moon = Image.open(os.path.join(ROOT, 'code', 'public', 'night', 'moon-path.png')).convert('RGBA')
    # ocean/front.png (whole scene, alpha): the front matte.
    # The two small palms' crown layers and the trunk segments are rough
    # cut-outs of the scene that carry a rim of STILL water round the palm;
    # the moving surf stopped dead at that rim (hard-edged blocks of foam
    # round the trees). Masked by this, they are palm only and the live
    # water shows right up to the fronds and the bark.
    notw = Image.fromarray((matte * 255).astype(np.uint8))
    front = Image.new('L', (1670, 941), 255)
    front.paste(notw, (x0, y0))
    fa = np.asarray(front).copy(); fa[:HORIZON + 2] = 255
    fimg = Image.new('RGBA', (1670, 941), (255, 255, 255, 0)); fimg.putalpha(Image.fromarray(fa))
    fimg.save(os.path.join(out_dir, 'front.png'), optimize=True)
    for t in ('morning', 'afternoon', 'evening', 'night'):
        a = np.asarray(Image.open(os.path.join(ROOT, 'code', 'public', f'desk-scene-{t}.webp')).convert('RGB').crop(BOX)).astype(np.float64)
        tex = build_tex(a)
        p = os.path.join(out_dir, f'water-{t}.webp')
        Image.fromarray(tex.clip(0, 255).astype(np.uint8)).save(p, 'webp', quality=92, method=6)
        # calm-<time>.webp: the same water with the photo's own WHITE FOAM
        # taken out (filled from the blue water round it). The layer fades
        # between the two with each wave, so the painted foam lines are not
        # frozen: they die away to blue after a wave breaks and build again.
        # SOFT, not a cut-out: each pixel goes toward the blue of the real
        # water round it by how white it is (foam_w), and keeps half of its
        # own fine detail, so the calm water still has ripples. (A hard foam
        # mask filled with flat colour left blocky slabs of plain blue.)
        blue_src = (shrink(water, 3) & (foam_w < 0.08)).astype(np.float64)
        local = None
        for rad in (10, 24, 60):
            den = gblur(blue_src, rad)
            est = np.dstack([gblur(tex[..., c] * blue_src, rad) for c in range(3)]) / np.maximum(den, 1e-3)[..., None]
            local = est if local is None else np.where((have > 0.1)[..., None], local, est)
            have = den if rad == 10 else np.maximum(have, den)
        detail = tex - np.dstack([gblur(tex[..., c], 3) for c in range(3)])
        wsoft = foam_w[..., None]
        calm = tex * (1 - wsoft) + (local + 0.5 * detail) * wsoft
        Image.fromarray(calm.clip(0, 255).astype(np.uint8)).save(os.path.join(out_dir, f'calm-{t}.webp'), 'webp', quality=92, method=6)
        if prev: Image.fromarray(calm.clip(0, 255).astype(np.uint8)).save(os.path.join(prev, f'calm-{t}.png'))
        al = show * 255
        if t == 'night':
            full = Image.new('L', (1670, 941), 0)
            full.paste(moon.getchannel('A'), (MOON_AT[0], MOON_AT[1]))
            keep = ~grow(np.asarray(full.crop(BOX)) > 8, 5)
            al = al * gblur(keep.astype(np.float64), 1.6)
        al *= np.clip((np.arange(y0, y1) - HORIZON) / 10, 0, 1)[:, None]     # eases in below the horizon
        mp = os.path.join(out_dir, f'mask-{t}.png')
        # R = where the layer shows; G = how far the pixel is from the SHORE
        # (px above the water's edge, / SHORE_RANGE): the breaking waves run
        # in along it
        rgb = np.dstack([al, shore, np.zeros_like(al)]).astype(np.uint8)
        Image.fromarray(rgb, 'RGB').save(mp, optimize=True)
        print(t, os.path.getsize(p), os.path.getsize(mp))
        if prev:
            Image.fromarray(tex.clip(0, 255).astype(np.uint8)).save(os.path.join(prev, f'water-{t}.png'))
            red = a.copy(); red[..., 0] = np.maximum(red[..., 0], al)
            Image.fromarray(red.clip(0, 255).astype(np.uint8)).save(os.path.join(prev, f'mask-{t}.png'))
    print('BOX', BOX)

if __name__ == '__main__':
    main()
