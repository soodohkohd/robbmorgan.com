#!/usr/bin/python3
"""Clean plates under the swaying palm crowns: code/public/palm-plate-<time>.webp.

The .palm-breeze-* layers are masked COPIES of the scene that rotate. The
scene image underneath still has the original crowns, so whenever a copy
swings aside the static palm shows through as a ghost (obvious in the
'wind' weather). This paints the crowns OUT of a crop of each scene: inside
each breeze layer's mask (+ a margin), palm pixels (fronds and the trunk
tops they carry) are filled from the surrounding sky / ocean by normalized
convolution at growing radii (a smooth inpaint). The page lays the plate over
the scene image and under the breeze layers.

Region: scene px PLATE_BOX. Rerun if a desk-scene image or a palm-breeze
bbox / mask changes.

Usage: /usr/bin/python3 artifacts/make-palm-plates.py [--preview DIR]
"""
import os, sys
from PIL import Image, ImageDraw, ImageFilter
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
W, H = 1670, 941
PLATE_BOX = (1030, 0, 1530, 440)   # down past the last trunk bottom (palm 2, y 432)

# palm-breeze layer bboxes (% of the scene, from landing.scss) + their masks
# (objectBoundingBox points from landing.html / clip-path % from landing.scss)
LAYERS = {
    '1':  ((62.5, 0.1, 10.0, 17.9), '0.23,0 0.79,0.006 0.93,0.101 0.97,0.223 1,0.413 0.98,0.542 0.95,0.642 0.9,0.777 0.77,0.888 0.65,0.955 0.53,1 0.43,0.994 0.34,0.933 0.325,0.82 0.325,0.665 0.21,0.635 0.09,0.625 0,0.60 0.02,0.425 0.09,0.179'),
    '2':  ((72.3, 1.4, 9.0, 18.1), '0.522,0 0.722,0.044 0.867,0.122 0.967,0.254 1,0.414 0.978,0.525 0.933,0.624 0.867,0.768 0.744,0.873 0.622,0.972 0.522,1 0.389,0.989 0.278,0.923 0.156,0.845 0.056,0.713 0.022,0.552 0,0.414 0.067,0.254 0.244,0.061'),
    '3a': ((79.2, 10.4, 4.34, 15.4), '1.3,0 1.3,1 0.53,0.948 0.299,0.851 0.138,0.721 0.023,0.578 0.184,0.396 0.0,0.351 0.254,0.286 0.208,0.182 0.484,0.11 0.484,0.11 0.783,0'),
    '3b': ((84.9, 9.5, 2.9, 13.4), '-0.4,0 0.241,0.0 0.586,0.075 0.862,0.231 0.966,0.403 1.0,0.657 0.724,0.851 0.448,0.978 0.207,1.0 -0.4,1'),
    '4':  ((69.3, 32.2, 4.6, 7.9), '.565,0 .826,.076 1,.316 1,.57 .957,.81 .739,1 .543,.987 .348,.962 .109,.81 0,.532 .043,.241 .283,.013'),
    '5':  ((75.4, 38.0, 3.0, 6.1), '.5,0 .8,.098 .967,.311 1,.639 .8,.787 .567,1 .267,.984 .033,.803 0,.541 .067,.164'),
}
TOP_KEEP = 1        # px, EVENING only: its 1-px dark top border row stays original. Other
                    # scenes have no border, so nothing is kept (keeping 9 rows left the
                    # original frond TIPS still while the crown swayed: a static band)
GROW_OUT = 4        # px: erase a little beyond each crown mask (outer tips)
GROW_OUT_3B = 6     # (a bigger margin erased open sky + clouds: don't)
# The three tall TRUNKS are erased too: they are separate swaying layers now
# (landing.ts PALM_TRUNKS: a chain of segments that bends, more toward the
# top), so the plate must show what is BEHIND them. Only the top of a trunk
# travels more than a pixel or two, so the fill is rarely seen.
TRUNK_HALF = 9      # px: half-width of the erased trunk column. NARROWER than the trunk layers (10): a wider fill showed as pale slivers either side of a still trunk base
# trunk centerlines (scene px), same as palm-trunk-lights.ts: top -> bottom
TRUNKS = [
    [(1124, 172), (1121, 210), (1116.5, 250), (1111.5, 300), (1103.5, 352), (1102, 360)],
    [(1276.5, 186), (1272, 220), (1265.5, 260), (1261, 300), (1257, 340), (1255, 360), (1254, 380), (1252, 410), (1251, 432)],
    [(1374, 248), (1371, 260), (1367.5, 280), (1363, 300), (1359, 320), (1355.5, 340), (1351.5, 360), (1347, 380), (1343, 400), (1341, 412)],
]
GROW = 5            # px around palm pixels (the photo's soft frond halo)
MULLION = (1376, 1430)

def palm_pixels(t, a):
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    lum = 0.299 * r + 0.587 * g + 0.114 * b
    if t == 'night':
        return lum < 17
    if t == 'evening':
        return lum < 100
    return (lum < 115) | ((g > b + 6) & (lum < 195))

def blur(x, r):
    """Float Gaussian-ish blur: three passes of a separable box filter."""
    k = max(1, int(r))
    for _ in range(3):
        for ax in (0, 1):
            c = np.cumsum(np.pad(x, [(k + 1, k) if i == ax else (0, 0) for i in range(x.ndim)], mode='edge'), axis=ax)
            hi = np.take(c, range(2 * k + 1, c.shape[ax]), axis=ax)
            lo = np.take(c, range(0, c.shape[ax] - 2 * k - 1), axis=ax)
            x = (hi - lo) / (2 * k + 1)
    return x

def inpaint(a, hole, dirty=None):
    """Row-wise fill: sky and ocean change mostly top-to-bottom (and the
    horizon is a hard line), so each hole run in a row is spanned linearly
    between the real pixels just left and right of it (a few px in, to skip
    anti-aliased edges). Then a light blur INSIDE the hole only."""
    out = a.copy()
    Hh, Ww = hole.shape
    unfilled = np.zeros(hole.shape, bool)
    for y in range(Hh):
        row = hole[y]
        x = 0
        while x < Ww:
            if not row[x]:
                x += 1; continue
            x2 = x
            while x2 < Ww and row[x2]: x2 += 1
            # sample the nearest CLEAN pixels (skip kept trunks, other palms)
            bad = dirty[y] if dirty is not None else row
            xl = x - 1
            while xl >= 0 and x - xl < 40 and (bad[xl] or row[xl]): xl -= 1
            if xl >= 0 and (bad[xl] or row[xl]): xl = -1          # too far: no left sample
            xr = x2
            while xr < Ww and xr - x2 < 40 and (bad[xr] or row[xr]): xr += 1
            if xr < Ww and (bad[xr] or row[xr]): xr = Ww
            l = a[y, max(0, xl - 2):xl + 1].mean(0) if xl >= 0 else None
            r = a[y, xr:min(Ww, xr + 3)].mean(0) if xr < Ww else None
            if l is None: l = r
            if r is None: r = l
            if l is None:                      # nothing clean in this row
                unfilled[y, x:x2] = True; x = x2; continue
            n = x2 - x
            t = (np.arange(n) + 1) / (n + 1)
            out[y, x:x2] = l[None] * (1 - t[:, None]) + r[None] * t[:, None]
            x = x2
    # rows with no clean pixel: fill those columns from the nearest filled
    # pixels above and below instead
    if unfilled.any():
        for x in np.nonzero(unfilled.any(0))[0]:
            col = unfilled[:, x]
            for y in np.nonzero(col)[0]:
                # copy the nearest filled pixel ABOVE (the sky), never from
                # below (city lights / shore would smear up into the sky)
                above = np.nonzero(~col[:y])[0]
                src = above[-1] if len(above) else np.nonzero(~col)[0][0]
                out[y, x] = out[src, x]
    sm = blur(out, 2)
    out[hole] = sm[hole]
    return out

def gblur2(a, sigma):
    r = int(sigma * 3); k = np.exp(-0.5 * (np.arange(-r, r + 1) / sigma) ** 2); k /= k.sum()
    a = np.apply_along_axis(lambda v: np.convolve(np.pad(v, r, mode='edge'), k, mode='valid'), 1, a)
    return np.apply_along_axis(lambda v: np.convolve(np.pad(v, r, mode='edge'), k, mode='valid'), 0, a)

def main():
    prev = sys.argv[sys.argv.index('--preview') + 1] if '--preview' in sys.argv else None
    x0, y0, x1, y1 = PLATE_BOX
    # Erase every frond in and just around each crown mask (grown OUT a few
    # px, so even the outer tips and the drooping lower fronds go; the swaying
    # copy carries them).
    reg = np.zeros((y1 - y0, x1 - x0), bool)
    for key, ((l, t, w, h), pts) in LAYERS.items():
        if key in ('4', '5'):
            continue          # the small distant palms barely sway: leave them (a fill there shows as a halo)
        L, T, Wd, Ht = l / 100 * W, t / 100 * H, w / 100 * W, h / 100 * H
        poly = [(L + float(p.split(',')[0]) * Wd - x0, T + float(p.split(',')[1]) * Ht - y0) for p in pts.split()]
        m = Image.new('L', (x1 - x0, y1 - y0), 0)
        ImageDraw.Draw(m).polygon(poly, fill=255)
        g = GROW_OUT_3B if (l, t) == LAYERS['3b'][0][:2] else GROW_OUT
        reg |= np.asarray(m.filter(ImageFilter.MaxFilter(2 * g + 1))) > 0
    # palm 1's mask was pulled back from the monitor (a crown copy carrying a
    # sliver of it dragged a dark spike out of the monitor's edge); the frond
    # tips it no longer carries are still ERASED here, or they sit frozen
    # above the monitor while the crown sways
    reg[100 - y0:124 - y0, 1046 - x0:1102 - x0] = True
    reg[124 - y0:146 - y0, 1086 - x0:1102 - x0] = True   # (from 1086: the static monitor patch ends at 1085.6; a frond bit left between the two sat still as a dark spot)
    reg[124 - y0:, :1086 - x0] = False         # never the MONITOR (its top-right corner sits in palm 1's box: the fill ate the corner)
    yy, xx = np.mgrid[y0:y1, x0:x1]
    trunk = np.zeros(reg.shape, bool)
    for pts in TRUNKS:
        ys = np.array([p[1] for p in pts]); xs = np.array([p[0] for p in pts])
        cx = np.interp(yy, ys, xs)
        trunk |= (np.abs(xx - cx) <= TRUNK_HALF) & (yy >= ys[0] - 8) & (yy <= ys[-1])
    # the mullion stays; it LEANS (1384-1427 at the top, 1376-1417 at y 507)
    for yy_ in range(y1 - y0):
        f = (yy_ + y0) / 507
        reg[yy_, int(1383 - 8 * f) - x0:int(1428 - 10 * f) - x0] = False
        trunk[yy_, int(1383 - 8 * f) - x0:int(1428 - 10 * f) - x0] = False
    for t in ('morning', 'afternoon', 'evening', 'night'):
        im = Image.open(os.path.join(ROOT, 'code', 'public', f'desk-scene-{t}.webp')).convert('RGB').crop(PLATE_BOX)
        a = np.asarray(im).astype(np.float64)
        palm = palm_pixels(t, a)
        # + the soft halo: pixels clearly darker / greener than this row's sky,
        # but ONLY right next to real fronds (darker evening clouds are not palms)
        halo = np.zeros_like(palm)
        for yy in range(a.shape[0]):
            row = a[yy]; lum = row.sum(1)
            sky = np.median(row[lum >= np.percentile(lum, 80)], 0)
            d = np.sqrt(((row - sky) ** 2).sum(1))
            halo[yy] = (d > 28) & (lum < sky.sum() - 15)
        near = np.asarray(Image.fromarray((palm * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(9))) > 0
        palm |= halo & near
        palm_all = palm.copy()
        if t == 'evening':
            palm[:TOP_KEEP - y0, :] = False                # its top border row stays
        palm &= reg
        palm = np.asarray(Image.fromarray((palm * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(2 * GROW + 1))) > 0
        palm &= reg
        palm |= trunk                                      # the trunks go too (they sway as their own layers)
        # the post's sunlit right edge beside palm 3's crown (a pale strip just
        # right of the dark post, x ~1424-1434): the fronds stand in front of
        # it, so when 3b swings away it must not stay behind as a pale line
        for yy_ in range(60 - y0, 240 - y0):
            e = int(1428.5 - 0.0256 * (yy_ + y0)) + 1
            palm[yy_, e - x0:1436 - x0] = True
        dirty = np.asarray(Image.fromarray((palm_all * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(5))) > 0
        dirty[118 - y0:, :1090 - x0] = True        # the monitor (its screen glows): never sample it
        dirty |= trunk
        for yy_ in range(y1 - y0):                 # nor the mullion beside palm 3's trunk
            f = (yy_ + y0) / 507
            dirty[yy_, int(1381 - 8 * f) - x0:int(1430 - 10 * f) - x0] = True
        # Round the monitor's corner EVERYTHING goes, not only what the colour
        # test calls palm: the crown's mask stops at x ~1098 there, so nothing
        # left of it is carried by the swaying copy, and the dim frond halo the
        # test missed stayed behind as stray dark smudges beside the monitor.
        palm[100 - y0:124 - y0, 1046 - x0:1099 - x0] = True
        palm[124 - y0:150 - y0, 1086 - x0:1099 - x0] = True
        out = inpaint(a, palm, dirty)
        # just above the monitor the fill's blur smeared the monitor's dark top
        # edge upward (a grey smudge sitting on the monitor): take the sky
        # from the row above the smear instead
        # Everything erased round the monitor's corner (above it and right of
        # it) is filled SMOOTHLY from the true sky pixels round it (weighted
        # blur, widening until it finds some): never the monitor, never a
        # frond. Tried and rejected here: copying one row down (a pale block
        # above the top edge), the row-wise inpaint (a pale wedge with a hard
        # edge), one flat sky colour (a flat block: the sky is hazier near the
        # fronds than above them).
        zone = np.zeros(palm.shape, bool)
        zone[100 - y0:124 - y0, 1046 - x0:1104 - x0] = True
        zone[124 - y0:150 - y0, 1086 - x0:1104 - x0] = True
        zone &= palm
        # + the bit of sky inside the monitor's bounding corner but outside its
        # rounded corner (radius ~13, centre 1072.6, 137.3; = .monitor-patch)
        cy_, cx_ = np.mgrid[122 - y0:139 - y0, 1070 - x0:1088 - x0]
        corner = np.hypot(cx_ + x0 - 1072.6, cy_ + y0 - 137.3) > 13 + 0.4     # (incl. the photo's pale rim there: against the cleaned sky it stood out as a bright crescent)
        zone[122 - y0:139 - y0, 1070 - x0:1088 - x0] |= corner & (cx_ + x0 > 1072.6) & (cy_ + y0 < 137.3)
        zone[137 - y0:150 - y0, 1086 - x0:1089 - x0] = True      # the same rim down the right edge
        src = ~palm & ~dirty
        src[122 - y0:, :1088 - x0] = False                 # the monitor
        src = src.astype(np.float64)
        fill = np.zeros_like(out); got = np.zeros(palm.shape, bool)
        for sg_ in (3.0, 7.0, 16.0):
            den = gblur2(src, sg_)
            est = np.dstack([gblur2(a[..., c] * src, sg_) for c in range(3)]) / np.maximum(den, 1e-4)[..., None]
            use = ~got & (den > 0.04)
            fill[use] = est[use]; got |= use
        wz = (np.clip(gblur2(zone.astype(np.float64), 1.5) * 1.5, 0, 1) * zone * got)[..., None]
        out = out * (1 - wz) + fill * wz
        # the row ON the monitor's top edge is half monitor, half sky and is not
        # erased; a frond tip that touched it there stayed as a dark notch on
        # the edge. Median along the edge takes it out.
        # (eased in from the left over 14 px: starting abruptly, the cleaned
        # stretch of the edge began with a visible step)
        for yy_ in range(120 - y0, 127 - y0):
            r_ = out[yy_, 1030 - x0:1094 - x0].copy()
            med = np.stack([np.median(r_[max(0, i - 9):i + 10], 0) for i in range(10, 56)])     # x 1040..1085
            ramp = np.clip((np.arange(1040, 1086) - 1040) / 14.0, 0, 1)[:, None]
            out[yy_, 1040 - x0:1086 - x0] = out[yy_, 1040 - x0:1086 - x0] * (1 - ramp) + med * ramp
        # a touch of grain so the fill doesn't read as a flat smear
        out[palm] += np.random.default_rng(1).normal(0, 1.2, (palm.sum(), 3))
        plate = Image.fromarray(out.clip(0, 255).astype(np.uint8))
        p = os.path.join(ROOT, 'code', 'public', f'palm-plate-{t}.webp')
        plate.save(p, 'webp', quality=88, method=6)
        print(t, os.path.getsize(p), 'bytes')
        if prev:
            plate.save(os.path.join(prev, f'plate-{t}.png'))

def sample_cols(a, xs):
    """Columns of a at fractional x positions (linear interpolation)."""
    x0 = np.clip(np.floor(xs).astype(int), 0, a.shape[1] - 2)
    f = (xs - x0)[None, :, None]
    return a[:, x0] * (1 - f) + a[:, x0 + 1] * f

def palm3a_textures():
    """Same idea for .palm-breeze-3a (scene px 1323-1395 x 98-243): its box
    runs right UNDER the mullion; the frame (x > 1380) is covered by the
    fronds just left of it, smoothly stretched. 3x size."""
    box = (1323, 98, 1395, 243)
    for t in ('morning', 'afternoon', 'evening', 'night'):
        a = np.asarray(Image.open(os.path.join(ROOT, 'code', 'public', f'desk-scene-{t}.webp')).convert('RGB').crop(box)).astype(np.float64)
        # STRETCH the real fronds of x 1365-1380 smoothly over 1365-1395
        # (identity at 1365, so the join is seamless; streaks and a mirror
        # both looked fake)
        xs = np.arange(1365, 1395).astype(float)
        u = (xs - 1365) / 30
        src = 1365 + 30 * u - 15 * u * u
        a[:, 1365 - box[0]:1395 - box[0]] = sample_cols(a, src - box[0])
        # ALPHA = the fronds matte, stretched the same way (as palm3b): the texture is FRONDS ONLY. As a solid picture
        # the part of it that lies under the post carried sky, and since this layer SWAYS, that strip of plain sky kept
        # swinging out to the left of the post: a pale patch beside it, in front of any cloud there (Robb, Dec 21, three
        # times). With no sky in the texture there is nothing to swing out.
        F = np.asarray(Image.open(os.path.join(ROOT, 'code', 'public', 'sky-plane', f'fronds-{t}.png')).convert('RGBA').crop(box))[..., 3:4].astype(np.float64)
        F[:, 1365 - box[0]:1395 - box[0]] = sample_cols(F, src - box[0])
        im = Image.fromarray(np.dstack([a, F]).clip(0, 255).astype(np.uint8), 'RGBA').resize(((box[2] - box[0]) * 3, (box[3] - box[1]) * 3), Image.LANCZOS)
        p = os.path.join(ROOT, 'code', 'public', f'palm3a-{t}.webp')
        im.save(p, 'webp', quality=90, method=6)
        print('palm3a', t, os.path.getsize(p))

def palm3b_textures():
    """Texture for the .palm-breeze-3b layer (scene px 1418-1466 x 89-215,
    i.e. its box, which starts UNDER the mullion): the scene, with the frame
    and its bright highlight (x < 1432) covered by the fronds just right
    of it, smoothly stretched, so they continue under the frame. 3x size."""
    box = (1418, 89, 1466, 215)
    for t in ('morning', 'afternoon', 'evening', 'night'):
        a = np.asarray(Image.open(os.path.join(ROOT, 'code', 'public', f'desk-scene-{t}.webp')).convert('RGB').crop(box)).astype(np.float64)
        # STRETCH the real fronds of x 1432-1448 smoothly over 1418-1448
        xs = np.arange(1418, 1449).astype(float)
        u = (1448 - xs) / 30
        src = 1448 - 30 * u + 14 * u * u
        a[:, 0:1449 - box[0]] = sample_cols(a, src - box[0])
        # ALPHA for the part that lies under the post (x < 1432): the fronds
        # matte, stretched the same way, so that strip is FRONDS ONLY. As a
        # solid strip it carried the sky between the fronds with it, and in a
        # gust, swung out from behind the post, that showed as a pale wedge
        # with a hard slanted edge beside the post (Robb, Dec 21). 
        F = np.asarray(Image.open(os.path.join(ROOT, 'code', 'public', 'sky-plane', f'fronds-{t}.png')).convert('RGBA').crop(box))[..., 3:4].astype(np.float64)
        F[:, 0:1449 - box[0]] = sample_cols(F, src - box[0])
        # (the WHOLE texture carries the matte, not just the strip: with the strip keyed here and the rest cut by
        #  the CSS frond mask, the mask's own straight cut at the post travelled with each branch and showed as
        #  cut-and-paste edges in the fronds. One continuous matte, no cut anywhere; the CSS no longer masks 3b by fronds.)
        alpha = F
        im = Image.fromarray(np.dstack([a, alpha]).clip(0, 255).astype(np.uint8), 'RGBA').resize(((box[2] - box[0]) * 3, (box[3] - box[1]) * 3), Image.LANCZOS)
        p = os.path.join(ROOT, 'code', 'public', f'palm3b-{t}.webp')
        im.save(p, 'webp', quality=90, method=6)
        print('palm3b', t, os.path.getsize(p))

if __name__ == '__main__':
    main()
    palm3a_textures()
    palm3b_textures()
