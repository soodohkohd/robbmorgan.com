#!/usr/bin/env python3
"""Everything the windows beside the desk need to show the desk's own LIVE world (code: landing/rooms/outside.ts):
  rooms/out-<t>.webp         the land and sea of the whole view (views/pan-<t>.png, prompts/pan.txt), sky cut away;
                             desk-scene px x 280..1520, y -90..560 (PLATE in outside.ts)
  ocean/wide-*, ocean/pane-* the same three textures ocean-flow.ts uses on the desk, for the balcony / the right view's window
  rooms/living-w-<t>.webp    the living room and its balcony with everything outdoors cut out (matte: views/balcony-key.png)
  rooms/living-w-mask.png    that matte alone;  rooms/palm-<t>.webp, palm-trunk-<t>.webp: one of the desk's palms
Run after finish.py (the pane is read from its office-n pictures)."""
import importlib.util, os, sys
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import tone, oneshape
import numpy as np
from PIL import Image, ImageFilter
H = os.path.dirname(os.path.abspath(__file__)); P = H + '/../../code/public/'; T = ('morning', 'afternoon', 'evening', 'night')
sp = importlib.util.spec_from_file_location('flow', H + '/../make-ocean-flow.py'); flow = importlib.util.module_from_spec(sp); sp.loader.exec_module(flow)
g = flow.gblur; op = lambda p: np.asarray(Image.open(p).convert('RGB')).astype(float)
im8 = lambda a: Image.fromarray(a.clip(0, 255).astype('uint8'))
X0, Y0, X1, Y1, K = 280, -90, 1520, 560, 1536 / 1240
def pans():
    out = {}
    for t in T:
        a = op(f'{H}/views/pan-{t}.png')
        d = op(f'{P}desk-scene-{t}.webp')
        # tone: row by row, what the desk's right windows show against the same columns here (medians: no palms)
        rows = np.arange(193, 425); mine = lambda y, x0, x1: np.median(a[int((y + 150) * K), int((x0 - X0) * K):int((x1 - X0) * K)], 0)
        ref = np.stack([np.median(np.concatenate([d[y, 1150:1230], d[y, 1290:1340], d[y, 1440:1500]]), 0) for y in rows]); cur = np.stack([np.median(np.stack([mine(y, 1150, 1230), mine(y, 1290, 1340), mine(y, 1440, 1500)]), 0) for y in rows])
        r = (ref + 4) / (cur + 4); r = np.stack([np.convolve(np.pad(r[:, c], 30, 'edge'), np.hanning(61) / np.hanning(61).sum(), 'same')[30:-30] for c in range(3)], 1).clip(.5, 2)
        y = np.arange(a.shape[0]) / K - 150; G = np.stack([np.interp(y, rows, r[:, c]) for c in range(3)], 1); mean = r.mean(0)
        k = np.clip((y - 400) / 90, 0, 1)[:, None]; G = G * (1 - k) + (mean * .6 + .4) * k; print('tone', t, r.mean(0).round(2))
        out[t] = (a, G)
    q = out['afternoon'][0]; sea = ((q[..., 2] > q[..., 0] + 14) & (np.arange(q.shape[0])[:, None] > (192 + 150) * K)).astype(float); sea = flow.shrink(flow.grow(sea > 0, 6), 5).astype(float); sea = (g(sea, 2) * (1 - np.clip((q.mean(2) - 165) / 40, 0, 1) * np.clip((70 - (q[..., 2] - q[..., 0])) / 40, 0, 1)))[..., None]      # (white foam stays white)
    return {t: a * (G[:, None] * sea + G.mean(1)[:, None, None] * (1 - sea)) for t, (a, G) in out.items()}
PAN = {}
def plates(P_):
    a = P_['afternoon']; hz = int((193 + 150) * K); sky = np.median(a[:, 900:1500], 1)                 # each row's sky, over the open sea
    d = np.abs(a - sky[:, None]).max(2); land = np.zeros(a.shape[:2], bool); land[hz - 1:] = True
    for x in range(a.shape[1]):                                                                    # the hills: down from the first row that is clearly not sky
        col = d[hz - 90:hz, x] > 26; q = np.nonzero(col[:-3] & col[1:-2] & col[2:-1])[0]
        if len(q) and x < 520: land[hz - 90 + q[0]:, x] = True
    m = g(land.astype(float), 1.0); y0, y1 = int((Y0 + 150) * K), int((Y1 + 150) * K)
    for t in T:
        rgba = np.dstack([P_[t], m * 255])[y0:y1]; Image.fromarray(rgba.clip(0, 255).astype('uint8'), 'RGBA').save(f'{P}rooms/out-{t}.webp', 'webp', quality=86, method=6)
COVE = [(560, 216), (530, 220), (497, 226.5), (470, 230), (447, 234.5), (425, 239.5), (407, 246), (394, 253), (387.5, 260), (388, 267), (393, 273), (407, 280.5), (437, 290), (467, 299), (513, 312.5), (567, 326), (633, 341), (700, 356)]
def fronts(points, x0, y0, H_, n):
    """The far end of the bay, where the beach bends round (Robb: the waves go on round the bend and a little way up the far beach, smaller, slowly, and in an
    organic curve). NOT the distance to the nearest shore: between two arms so close together that comes to a point, and the point races. Each front is the
    SHORE'S OWN CURVE moved out into the bay: at the bend straight out and not far (it is far off: narrow gaps, slow), along the near beach more and more up
    the picture, until it is the plain distance. -> how far out each point is, where the layer shows, and where the fronts cast no shade (the mask's blue)."""
    from scipy.interpolate import splprep, splev, griddata, PchipInterpolator
    from PIL import ImageDraw
    p = np.array(points, float); tck, _ = splprep(p.T, s=14); q = np.array(splev(np.linspace(0, 1, 260), tck)); Y, X = np.mgrid[y0:y0 + H_, x0:x0 + n].astype(float)
    nose = int(q[0].argmin()); along = np.where(np.arange(260) < nose, -(q[0] - q[0].min()), q[0] - q[0].min())             # px along x from the bend: < 0 the far beach, > 0 the near one
    dx = PchipInterpolator([-190, -60, 0, 50, 130, 250, 340, 450], [.46, .5, .52, .46, .3, .1, 0, 0])(along); dy = PchipInterpolator([-190, -60, 0, 50, 130, 250, 340, 450], [.05, .07, -.02, -.17, -.36, -.8, -1, -1])(along)
    out = np.arange(-24, 186, 3.); px = (q[0][None] + dx[None] * out[:, None]).ravel(); py = (q[1][None] + dy[None] * out[:, None]).ravel(); field = griddata((px, py), np.repeat(out, 260), (X, Y), 'linear')
    field = np.where(np.isfinite(field), field, 185); im = Image.new('L', (n * 4, H_ * 4)); ImageDraw.Draw(im).polygon([((u - x0) * 4, (v - y0) * 4) for u, v in [*q.T, (820, 150), (560, 150)]], fill=255); inside = np.asarray(im.resize((n, H_), Image.BOX)) / 255.
    return g(np.pad(field, 20, 'edge'), 2.2)[20:-20, 20:-20].clip(0, 185), inside
ease = lambda v, a, b: (lambda z: z * z * (3 - 2 * z))(np.clip((v - a) / (b - a), 0, 1))
def cove(x0, y0, H_, W_, shore, show, hz):
    n = 420; field, inside = fronts([*COVE, (760, 368.5), (820, 379)], x0, y0, H_, n); Y, X = np.mgrid[y0:y0 + H_, x0:x0 + n].astype(float); t = ease(X, 610, 700)
    shore = shore.astype(float); shore[:, :n] = (field * 255 / flow.SHORE_RANGE).clip(0, 255) * (1 - t) + shore[:, :n] * t
    own = inside * np.clip(field / 6, 0, 1) * ease(Y, y0 + 5, y0 + 16) * (1 - ease(X, 445, 520) * (1 - ease(Y, 250, 272))) * (1 - ease(X, 480, 548)); show = show.copy(); show[:, :n] = np.maximum(own, show[:, :n] * ease(X, 440, 500))
    return shore, show, 1 - ease(np.arange(x0, x0 + W_), 580, 800)[None].repeat(H_, 0)
# the same bay in the desk's left window: it is the same picture, only the near water's edge lies a little lower there
DESK_COVE = [*COVE[:11], (407, 282.5), (437, 295.5), (467, 307.5), (500, 318.5), (519, 324.5), (567, 339), (633, 354), (700, 369), (760, 381), (820, 392)]
def desk():
    """ocean/cove-water-<t>.webp, cove-mask.png: the sea in the DESK'S LEFT WINDOW (Robb: as good as from the balcony and the bedroom). The desk's own calm water
    (desk-scene-<t>.webp: its still surf was painted out by make-calm-shore.py), the balcony's fronts and clock. Box: SEAS.cove in ocean-flow.ts."""
    x0, y0, x1, y1 = 378, 206, 530, 346; H_, n = y1 - y0, x1 - x0; field, inside = fronts(DESK_COVE, x0, y0, H_, n); Y, X = np.mgrid[y0:y1, x0:x1].astype(float)
    a = op(f'{P}desk-scene-afternoon.webp')[y0:y1, x0:x1]; pane = np.asarray(Image.open(f'{P}night/fireworks-mask.png').getchannel('A'))[y0:y1, x0:x1] / 255.
    palm = np.clip((132 - a.mean(2)) / 22, 0, 1) * np.clip((34 - (a[..., 2] - a[..., 0])) / 16, 0, 1) * (Y > 283) * (X < 512); palm = np.clip(g(palm, .6) * 1.5, 0, 1)      # (the little palms on the beach stand in front)
    show = inside * np.clip(field / 6, 0, 1) * ease(Y, y0 + 5, y0 + 16) * (1 - ease(X, 455, 530) * (1 - ease(Y, 250, 272))) * pane * (1 - palm)
    Image.fromarray(np.dstack([show * 255, (field * 255 / flow.SHORE_RANGE).clip(0, 255), np.full_like(show, 255)]).astype('uint8'), 'RGB').save(f'{P}ocean/cove-mask.png', optimize=True)
    keep = (inside > .5) & (pane > .95) & (palm < .05); keep = flow.shrink(keep, 2)
    for t in T: im8(flow.paint_out(op(f'{P}desk-scene-{t}.webp')[y0:y1, x0:x1], keep)).save(f'{P}ocean/cove-water-{t}.webp', 'webp', quality=92, method=6)
def bend(x0, y0, H_, W_):
    """The water inside the bend, for the moving water's own picture."""
    from PIL import ImageDraw
    im = Image.new('L', (W_, H_)); ImageDraw.Draw(im).polygon([(u - x0, v - y0) for u, v in [*COVE, (700, 206), (640, 206)]], fill=255); return np.asarray(im) > 0
def water(name, box, hz, get, edge_deg, join=None):
    """Textures for ocean-flow.ts, box in the view's own px (1:1). hz: the row the moving water begins. `rail`: the wide sea carried on to the right, as from the
    balcony's rail; `railn`: round the corner to the north of it (join: where the shore has to start at the corner). (coast/build.py)"""
    bay, far = name in ('wide', 'rail'), name in ('wide', 'rail', 'railn')
    x0, y0, x1, y1 = box; a = get('afternoon'); r, gr, b = a[..., 0], a[..., 1], a[..., 2]; lum = a.mean(2)
    blue = (b > r + 16) & (b > gr - 6); foam = (lum > 140) & (r - b < 18); w = blue.copy()
    for _ in range(12): w |= foam & flow.grow(w, 3)
    w = flow.shrink(flow.grow(w, 2), 2); w[:hz - y0] = False; w = flow.grow(flow.shrink(w, 2), 2)
    # one sheet: everything connected to the open sea
    keep = np.zeros_like(w); keep[hz - y0 + 1:hz - y0 + 3] = w[hz - y0 + 1:hz - y0 + 3]
    while True:
        nx = flow.grow(keep, 4) & w
        if nx.sum() == keep.sum(): break
        keep = nx
    w = keep | (flow.shrink(flow.grow(keep, 9), 9) & (lum > 105)); w0 = w.copy(); H_, W_ = w.shape                       # (surf the colour test missed, not the palms)
    ys = np.where(w.any(0), H_ - 1 - np.argmax(w[::-1], 0), 0).astype(float); xs = np.arange(W_); e = np.array([np.percentile(ys[max(0, x - 40):x + 41], 85) for x in xs])
    edge = np.polyval(np.polyfit(xs, e, edge_deg), xs); edge += np.percentile(e - edge, 90)
    if far:
        # ONE smooth waterline: the traced edge had steps in it, and every wave was cut off at them (Robb, between the chair and
        # the table). The sand's own edge, medianed and smoothed; all water above it is in, but not the shore palms.
        # (a cubic through it: its little bends made S-shaped waves, and a shore palm at the right end curled them up)
        med = np.array([np.median(ys[max(0, x - 45):x + 46]) for x in xs]); ok = (med > 8) & (xs < 1135)
        for _ in range(4):
            fit = np.polyfit(xs[ok], med[ok], 3); ok &= np.abs(np.polyval(fit, xs) - med) < 7
        edge = np.polyval(fit, xs) + 1.5; top = int(edge[:1220].argmax())
        if bay: edge[top:] = edge[top]
        if join is not None: edge = 193 + np.maximum(join - 193 - .2686 * xs, 10) - y0      # (straight on: coast/build.py has the same line)
        green = flow.shrink(flow.grow((gr > b + 6) & (lum < 128), 1), 1); below = np.arange(H_)[:, None] > edge[None]; palm = below & green
        while True:                                                     # (a palm stands ON the shore: dark patches out in the waves are waves)
            nx = flow.grow(palm, 1) & green
            if nx.sum() == palm.sum(): break
            palm = nx
        w = ~below & (np.arange(H_)[:, None] > hz - y0) & ~flow.grow(palm, 1) & (edge[None] > hz - y0 + 3)
    # (round the corner the beach runs straight away from the eye: every front with it, narrower and narrower toward the horizon)
    apart = 1 if name != 'railn' else ((edge[0] + y0 - 193) / np.maximum(edge + y0 - 193, 12))[None]
    shore = np.clip((edge[None] - np.arange(H_)[:, None]) * apart / flow.SHORE_RANGE, 0, 1) * 255
    show = g(flow.shrink(w, 1).astype(float), 1.1) * (np.clip((edge[None] - np.arange(H_)[:, None]) / 5, 0, 1) if far else 1) * np.clip((np.arange(y0, y1) - hz) / 10, 0, 1)[:, None]
    shadeless = np.zeros_like(show)
    if bay: shore, show, shadeless = cove(x0, y0, H_, W_, shore, show, hz)
    # (it eases out at the sides of its box: beside it the still plate carries on)
    side = np.minimum(xs + 1, W_ - xs) / 14 if name == 'wide' else (xs + 1) / 14 if name == 'rail' else np.ones(W_); show = show * np.clip(side, 0, 1)[None]
    Image.fromarray(np.dstack([show * 255, shore, shadeless * 255]).astype('uint8'), 'RGB').save(f'{P}ocean/{name}-mask.png', optimize=True)
    if name == 'wide':       # the bay's water alone, for the fireworks' reflections (WIDE_REFL in fireworks.ts: scene px 290, 205, 660 x 215)
        al = np.zeros((215, 660)); al[y0 - 205:] = np.maximum(show, 0)[:420 - y0, :660]; fade = np.clip((660 - np.arange(660)) / 60, 0, 1)[None]
        # (the moving water begins at row 256; the bay itself runs on up to the far shore's lights: its blue, down from row 207)
        full = np.asarray(im8(PAN['afternoon']).resize((1240, 827), Image.LANCZOS)).astype(float)[205 + 150:420 + 150, 290 - X0:290 - X0 + 660]
        sea = (full[..., 2] > full[..., 0] + 22) & (full[..., 2] > full[..., 1] - 4); sea[:2] = False; sea[75:] = False; sea = flow.grow(flow.shrink(flow.shrink(flow.grow(sea, 1), 1), 2), 2)
        al = np.maximum(al, g(sea.astype(float), 1.2))
        z = Image.new('RGBA', (660, 215), (255, 255, 255, 0)); z.putalpha(Image.fromarray((al * fade * 255).clip(0, 255).astype('uint8'))); z.save(f'{P}rooms/bay-mask.png', optimize=True)
    if bay: w0 = w0 | flow.shrink(bend(x0, y0, H_, W_), 1); w = w | flow.shrink(bend(x0, y0, H_, W_), 1)
    tx = {t: flow.paint_out(get(t), flow.shrink(w0 if far else w, 2)) for t in T}; la = tx['afternoon'].mean(2)
    white = np.clip((la - 150) / 45, 0, 1) * np.clip((84 - (tx['afternoon'][..., 2] - tx['afternoon'][..., 0])) / 40, 0, 1)
    fw = np.clip(g(white * (shore < flow.FOAM_ZONE / flow.SHORE_RANGE * 255), 1.5), 0, 1); src = (flow.shrink(w, 3) & (fw < .1)).astype(float)
    for t in T:
        z = tx[t]; loc = None
        for rad in (16, 40, 90):
            den = g(src, rad); e2 = np.dstack([g(z[..., c] * src, rad) for c in range(3)]) / np.maximum(den, 1e-4)[..., None]; loc = e2 if loc is None else np.where((have > .08)[..., None], loc, e2); have = den if rad == 16 else np.maximum(have, den)
        loc = np.where((have > .01)[..., None], loc, z); det = z - np.dstack([g(z[..., c], 3) for c in range(3)])
        calm = z * (1 - fw[..., None]) + (loc + .5 * det) * fw[..., None]; im8(z).save(f'{P}ocean/{name}-water-{t}.webp', 'webp', quality=90, method=6); im8(calm).save(f'{P}ocean/{name}-calm-{t}.webp', 'webp', quality=90, method=6)
    print(name, 'shore', [(x0 + int(x), y0 + int(edge[x])) for x in range(0, W_, max(1, W_ // 6))]); return y0 + float(edge[-1])
# where the bare pots' picture is used: round the two plants, eased in (never over the window's post)
PLOT = np.zeros((1024, 1536)); PLOT[552:712, 236:397] = 1; PLOT[526:700, 494:660] = 1; PLOT = np.clip(g(PLOT, 2), 0, 1)[..., None]
def leaf_matte(): return np.maximum(*[np.load(f'{H}/renders/plant-{n}.npy').astype(float) for n in (1, 2)])       # (make-plants.py, run before this)
def pane():
    """The window beside the desk shows the desk's OWN sea carried on past its right edge (ocean-flow.ts, `pane`): its water for
    desk px x 1640..2084, y 244..554, and in that window's px where it shows and how far each point is from the beach.
    The water: up to x 1670 the desk's itself, from there the desk's mirrored, sheared so that its crests run STRAIGHT on."""
    X, Y = np.meshgrid(np.arange(1640, 2084), np.arange(244, 554)); d = np.maximum(X - 1668.5, 0)
    # Only the first few px are mirrored; from there it is the same water MOVED along its own crests (they fall .15 px per px at
    # the beach, not at all at the horizon), tile into tile. (Mirrored all the way, the crests met in arcs: a chevron pattern.)
    def look(a, sx, sy):
        over = np.maximum(sy - 428, 0); sy = np.where(over > 0, 428 - np.abs((over + 14) % 28 - 14), sy) - 244                  # (below that there is no water in the desk's picture)
        y0 = np.clip(np.floor(sy).astype(int), 0, a.shape[0] - 2); f = (sy - y0)[..., None]; x = np.clip(np.round(sx).astype(int) - 1076, 0, a.shape[1] - 1); return a[y0, x] * (1 - f) + a[y0 + 1, x] * f
    m = .15 * np.maximum(Y - 260, 0) / 216; ss = lambda z: z * z * (3 - 2 * z)
    def carried(a):
        near = look(a, np.where(d > 0, 1668.5 - d, X), Y - 2 * m * np.minimum(d, 60)); one = look(a, X - 200, Y - m * 200); two = look(a, X - 402, Y - m * 402)
        u = ss(np.clip((d - 4) / 40, 0, 1))[..., None]; v = ss(np.clip((d - 172) / 27, 0, 1))[..., None]; return (near * (1 - u) + one * u) * (1 - v) + two * v
    blur2 = lambda z, q: np.dstack([g(z[..., c], q) for c in range(3)])
    day = {}
    def take(p, night):
        z = carried(op(p))
        if not night: return z
        # (the moon's path lies in that water: past the corner, the mid-day water's own waves in the night's colour)
        o = carried(op(p.replace('night', 'afternoon'))); ratio = ((o + 6) / (blur2(o, 9) + 6)).mean(2, keepdims=True).clip(.6, 1.7); dark = blur2(np.where((d > 60)[..., None], z, 0), 1)
        calmrow = np.percentile(op(p)[:, 1440 - 1076:1500 - 1076], 45, axis=1); base = calmrow[np.clip((Y - m * d).astype(int) - 244, 0, 180)]
        w = ss(np.clip((d - 6) / 46, 0, 1))[..., None]; return z * (1 - w) + base * ratio * w
    # the glow of sun and moon falls away from the corner: as in the window's own picture (its columns, softly; none at the corner)
    vx = 835 - 835 * 835 / (X - 835.); vy = 330 + (Y - 193) * (835 - vx) / 835
    for t in T:
        w, c = take(f'{P}ocean/water-{t}.webp', t == 'night'), take(f'{P}ocean/calm-{t}.webp', t == 'night'); pic = np.asarray(Image.open(f'{P}rooms/office-n-{t}.webp').convert('RGB').resize((1670, 1113), Image.LANCZOS)).astype(float)[35:]
        q = pic[np.clip(vy, 0, 1077).astype(int), np.clip(vx, 0, 268).astype(int)]; rows = slice(26, 150); prof = q[rows].mean(0) / np.maximum(c[rows].mean(0), 1)
        prof = np.stack([np.convolve(np.pad(prof[:, i], 40, 'edge'), np.hanning(81) / np.hanning(81).sum(), 'same')[40:-40] for i in range(3)], 1); prof /= prof[30]; ease = np.clip(d[0] / 120, 0, 1)[:, None]; prof = (1 + (prof.clip(.25, 1.5) - 1) * ease)[None]
        im8(w * prof).save(f'{P}ocean/pane-water-{t}.webp', 'webp', quality=92, method=6); im8(c * prof).save(f'{P}ocean/pane-calm-{t}.webp', 'webp', quality=92, method=6)
    # where it shows: all that is not palm, shrub, sill or frame
    vX, vY = np.meshgrid(np.arange(-3, 272) + .5, np.arange(381, 562) + .5); f = 835 / (835 - vX); dX, dY = 835 + 835 * f, 193 + (vY - 330) * f
    a = np.asarray(Image.open(f'{P}rooms/office-n-afternoon.webp').convert('RGB').resize((1670, 1113), Image.LANCZOS)).astype(float)[416:597, :272]; a = np.concatenate([a[:, :1]] * 3 + [a], 1); r_, g_, b_ = a[..., 0], a[..., 1], a[..., 2]; lum = a.mean(2)
    near = ((g_ > b_ + 4) | (r_ > b_ + 12) | ((lum < 88) & (b_ < 105))) & (vY > 555 - 45); near[:, 273:] = True
    keep = near.copy(); keep[:-1] = False; keep |= vY > 560                                          # only what stands up from the land below: dark patches out in the water are water
    while True:
        n = flow.grow(keep, 1) & near
        if (n | keep).sum() == keep.sum(): break
        keep |= n
    m0 = np.asarray(Image.open(f'{P}ocean/mask-afternoon.png').convert('RGB')).astype(float)[:, 560:590, 1].mean(1) / 255 * 170; q = np.arange(120, 220); fit = np.polyfit(q, m0[120:220], 1); shore0 = -fit[1] / fit[0] + 244; slope = .15
    edge = shore0 + slope * (dX - 1651); G = np.clip((edge - dY) / flow.SHORE_RANGE, 0, 1); show = (1 - g(keep.astype(float), .8)) * np.clip((dY - 256) / 10, 0, 1) * np.clip((edge - dY) / 5, 0, 1) * np.clip((271.5 - vX) / 1.5, 0, 1)
    Image.fromarray(np.dstack([show * 255, G * 255, np.zeros_like(G)]).clip(0, 255).astype('uint8'), 'RGB').save(f'{P}ocean/pane-mask.png', optimize=True); print('shore at the corner', round(float(shore0 + slope * 19), 1))
TONE = {}
def balcony():
    key = op(f'{H}/views/balcony-key.png'); bare = op(f'{H}/views/bare-key.png'); key = key * (1 - PLOT) + bare * PLOT        # (the two plants' leaves are layers of their own: plants())
    ref = op(f'{H}/views/living-w-afternoon.png')
    r, gr, b = key[..., 0], key[..., 1], key[..., 2]; mag = np.clip((np.minimum(r, b) - gr) / 200, 0, 1)                    # 1 = pure key colour
    m = 1 - np.clip((mag - .06) / .82, 0, 1); m[gr > np.minimum(r, b) - 6] = 1
    box = np.zeros(m.shape, bool); box[188:742, 276:1384] = True; m[~box] = 1                                          # the outdoors is only ever in here
    # is the cut-out where the photograph is? (the best shift, by edges)
    e = lambda z: np.abs(np.diff(z, axis=1))[200:700, 300:1300]; A = e(m); B = e(ref.mean(2)); best = max(((np.roll(np.roll(A, dy, 0), dx, 1) * B).sum(), dy, dx) for dy in range(-4, 5) for dx in range(-4, 5)); print('balcony matte shift', best[1:])
    m = np.roll(np.roll(m, best[1], 0), best[2], 1)
    # the railing's thin cables: broken into dashes by the key; each is one level line, as strong all along as it is mostly
    post = m[440:480].min(0) > .9; rail = np.where(post[None], 1, np.median(m[498:520, 440:1290], axis=1)[:, None]); m[498:520, 282:1376] = rail[:, 282:1376]; bay = m[520:738, 450:1290]; row = np.percentile(bay, 40, axis=1); base = np.median(row); lines = np.where(row > base + .15, np.percentile(bay, 60, axis=1), 0); m[520:738, 290:1376] = np.maximum(m[520:738, 290:1376], np.clip(lines, 0, .92)[:, None])
    # the key's stepped outlines (chairs, leaves) smoothed and drawn in a touch; the rail and the cables are left as they are, all along
    potty = (np.arange(1536)[None] < 662) & (np.arange(1024)[:, None] > 655); sm = np.where(potty, g(m, 1.3), g(m, .7)); level = np.zeros(m.shape, bool); level[504:526] = True; level[520:738] |= (lines > 0)[:, None]; level = flow.grow(level, 1); m = np.where((sm > .02) & (sm < .98) & ~level, np.clip((sm - .3) / .55, 0, 1), m)
    full = m > .97; shot = lambda t: op(f'{H}/views/living-w-{t}.png') * (1 - PLOT) + op(f'{H}/views/bare-{t}.png') * PLOT; day = shot('afternoon'); seen = flow.shrink(full, 2).astype(float)
    for t in T:
        a = day if t == 'afternoon' else oneshape.fit(shot(t), day, 'living-w', oneshape.keep('living-w').clip(0, 1), seen, say=f'living-w {t}'); w = flow.shrink(full, 1).astype(float); dark = np.median(a[300:480, 402:432].reshape(-1, 3), 0) * .8        # (the steel's own colour at this hour)
        d = g(w, 1.6); near = np.dstack([g(a[..., k] * w, 1.6) for k in range(3)]) / np.maximum(d, 1e-4)[..., None]; q = np.clip((d - .05) / .15, 0, 1)[..., None]
        # (what is thin all through, a cable, a chair's leg, is steel, whatever the photograph has behind or beside it)
        thick = flow.grow(flow.shrink(m > .9, 2), 3); lev = np.zeros(m.shape, bool); lev[520:738] = (lines > 0)[:, None]; lev = flow.grow(lev, 1); bar = (~thick) & (((np.arange(1536)[None] > 660) & (np.arange(1536)[None] < 1350)) | lev) & box & (np.arange(1024)[:, None] > 523)
        q = np.where(bar[..., None], q * 0, q)
        col = np.where(((m < .97) | bar)[..., None], near * q + dark * (1 - q), a)
        # the top rail's highlight: a running median along it (dark ticks were left where the key had broken it)
        strip = col[508:520, 444:1310].copy(); pad = np.pad(strip, ((0, 0), (35, 35), (0, 0)), 'edge'); col[508:520, 444:1310] = np.median(np.lib.stride_tricks.sliding_window_view(pad, 71, 1), -1)
        TONE[t] = tone.gain(col, 'living-w', t); col = tone.lay(col.astype(float).copy(), TONE[t], tone.shade(col, 'living-w') @ [.3, .59, .11])
        Image.fromarray(np.dstack([col, m * 255]).clip(0, 255).astype('uint8'), 'RGBA').save(f'{P}rooms/living-w-{t}.webp', 'webp', quality=88, method=6)
    # the sliding doors' two meeting stiles, with their handles: from the picture with the doors closed (views/doors-closed.png)
    shut = op(f'{H}/views/doors-closed.png'); steel = lambda z: z[300:480, 402:432].reshape(-1, 3).mean(0) + 2; day = steel(op(f'{H}/views/living-w-afternoon.png'))
    for t in T:
        k = steel(op(f'{H}/views/living-w-{t}.png')) / day; q = shut[24:934, 848:896] * k; al = np.ones(q.shape[:2])          # (the steel only, measured: x 857..888. A pixel more on either side is a line of the old daylight view)
        q[:, :10] = q[:, 10:11]; q[:, 40:] = q[:, 39:40]; al = np.minimum(al, np.clip(np.arange(48) - 7.9, 0, 1)[None]); al = np.minimum(al, np.clip(41.1 - np.arange(48), 0, 1)[None])
        q = q * TONE[t]
        Image.fromarray(np.dstack([q, al * 255]).clip(0, 255).astype('uint8'), 'RGBA').save(f'{P}rooms/doors-{t}.webp', 'webp', quality=90, method=6)
    m = np.maximum(m, leaf_matte())           # (the hour's light falls on the leaves too)
    z = Image.new('RGBA', (1536, 1024), (255, 255, 255, 0)); z.putalpha(Image.fromarray((m * 255).astype('uint8'))); z.resize((768, 512), Image.LANCZOS).save(f'{P}rooms/living-w-mask.png', optimize=True)
def palms():
    pts = [(1276.5, 186), (1272, 220), (1265.5, 260), (1261, 300), (1257, 340), (1255, 360), (1254, 380), (1252, 410), (1251, 432)]; ys = np.arange(150, 426); cx = np.interp(ys, [p[1] for p in pts], [p[0] for p in pts])
    cx[ys < 186] = 1276.5 + (186 - ys[ys < 186]) * .13
    for t in T:
        c = np.asarray(Image.open(f'{H}/../working/palm-crowns-{t}.webp').convert('RGBA').crop((1200, 6, 1360, 192))).copy(); yy, xx = np.mgrid[:186, :160]
        # ONE crown and nothing else: only what hangs together with its middle (scraps of the next palm floated beside it. Robb)
        keep = (c[..., 3] > 45) & ~((xx > 146) & (yy > 112)); seen = np.zeros_like(keep); seen[96:106, 72:82] = keep[96:106, 72:82]
        while True:
            nx = seen.copy(); nx[1:] |= seen[:-1]; nx[:-1] |= seen[1:]; nx[:, 1:] |= seen[:, :-1]; nx[:, :-1] |= seen[:, 1:]; nx &= keep
            if nx.sum() == seen.sum(): break
            seen = nx
        # (the skirt ends the crown: the stub of trunk under it, with scraps of sky, goes; the trunk's own picture runs up inside)
        c[..., 3] = np.where(flow.grow(seen, 1), c[..., 3], 0) * np.where((yy > 92) & (xx > 110), np.clip((75 - np.hypot(xx - 77, yy - 100)) / 10, 0, 1), 1) * np.where(xx > 118, np.clip((135 - yy) / 3, 0, 1), 1) * np.clip((172 - yy) / 7, 0, 1); pale = (yy > 158) & (xx > 58) & (xx < 102) & (c[..., :3].mean(2) > np.percentile(c[120:150, 66:90, :3], 75) + 25); pale = flow.grow(flow.shrink(pale, 1), 1); c[..., 3] = np.where(pale, 0, c[..., 3]); Image.fromarray(c).save(f'{P}rooms/palm-{t}.webp', 'webp', quality=90, method=6)
        d = op(f'{P}desk-palms-{t}.webp'); off = np.arange(-8, 8); S = np.zeros((len(ys), 16, 4))
        for i, yy in enumerate(ys):
            xs = cx[i] + off; j = xs.astype(int); f = (xs - j)[:, None]; S[i, :, :3] = d[yy, j] * (1 - f) + d[yy, j + 1] * f
            core = S[i, 6:10, :3].mean(0); bgc = (S[i, 0, :3] + S[i, 15, :3]) / 2; v = core - bgc; s = ((S[i, :, :3] - bgc) @ v) / max(1, v @ v); S[i, :, 3] = np.clip(s * 1.25, 0, 1) * 255 * (np.abs(off + .5) < 6.2); S[i, :, :3] = S[i, :, :3] * .4 + core * .6
        S[:, :, 3] = np.where(np.abs(off + .5) < 2.6, 255, S[:, :, 3]); S[ys < 178, :, :3] = S[(ys >= 178) & (ys < 200), :, :3].mean(0); Image.fromarray(S.clip(0, 255).astype('uint8'), 'RGBA').resize((32, 552), Image.LANCZOS).save(f'{P}rooms/palm-trunk-{t}.webp', 'webp', quality=90, method=6)
def skies():
    """sky/open-<t>.webp: the empty sky, whole. The page's own (sky/base-<t>.png) holds scraps of the desk where the desk hides it
    (the monitor, the hills, the post): there each row is carried across from the clean sky on both sides."""
    for t in T:
        a = np.asarray(Image.open(f'{P}sky/base-{t}.png').convert('RGB').resize((1670, 200), Image.LANCZOS)).astype(float); x = np.arange(1670)
        good = np.zeros((200, 1670), bool); good[:112, 590:1070] = True; good[:, 1440:1660] = True; good[:186, 1100:1370] = True; good[:120, 340:505] = True
        out = np.zeros_like(a)
        for y in range(200):
            q = np.nonzero(good[y])[0]
            for c in range(3): out[y, :, c] = np.interp(x, q, a[y, q, c])
        low = np.dstack([g(out[..., c], 7) for c in range(3)]); w = g(good.astype(float), 6)[..., None]; w = np.clip(w * 2 - 1, 0, 1); im8(a * w + low * (1 - w)).save(f'{P}sky/open-{t}.webp', 'webp', quality=92, method=6)
if __name__ == '__main__':
    do = sys.argv[1:] or ['skies', 'pan', 'pane', 'desk', 'balcony', 'palms']
    if 'pan' in do:
        P_ = pans(); PAN.update(P_); plates(P_); b = (290, 212, 1510, 476)      # (ocean-flow.ts has the same box)
        water('wide', b, 256, lambda t: np.asarray(im8(P_[t]).resize((1240, 827), Image.LANCZOS)).astype(float)[b[1] + 150:b[3] + 150, b[0] - X0:b[2] - X0], 3)
    if 'pane' in do: pane()
    if 'desk' in do: desk()
    if 'skies' in do: skies()
    if 'balcony' in do: balcony()
    if 'palms' in do: palms()
