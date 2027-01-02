#!/usr/bin/python3
"""Assets for the drifting clouds (code/src/app/landing/sky-clouds/): the
scene's own painted clouds, lifted off the sky so they can travel left ->
right, with more following them in.

Per time of day (morning, afternoon, evening; scene px 0-1670 x 0-SKY_H):
  sky/base-<t>.png     the CLEAR sky under the clouds (smooth; small, scaled up)
  sky/detail-<t>.webp  what the clouds add to / take from that sky (signed,
                       128 = nothing), as a strip two scenes long that wraps:
                       the scene's clouds, then the same ones mirrored
  sky/mask-<t>.png     where the layer shows: open glass above the skyline

The page draws base(x) + detail(x - drift). Rerun if a scene image changes.
usage: make-sky-clouds.py [--preview DIR]"""
import os, sys
from PIL import Image, ImageDraw, ImageFilter
import numpy as np
import importlib.util

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
W, SKY_H = 1670, 200
REACH = 170                             # px: how far a cloud is completed behind the curtain / monitor
GAP = 210                               # px: the widest thing a cloud is continued behind (a palm crown)
ROLL = {'evening': -830, 'afternoon': -170}   # 2 * (x of the main cloud) - W
MOON = (1575, 128)                      # the painted moon (night scene px)
GLOW = {'evening': 1.6}                 # extra light on clouds beside the setting sun (= GLOW in sky-clouds.ts)

_sp = importlib.util.spec_from_file_location('palm_plates', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'make-palm-plates.py'))
PP = importlib.util.module_from_spec(_sp); _sp.loader.exec_module(PP)      # the palm crowns' outlines and trunk lines

def blur(a, sx, sy):
    def k(s):
        r = int(s * 3); v = np.exp(-0.5 * (np.arange(-r, r + 1) / s) ** 2); return v / v.sum(), r
    kx, rx = k(sx); ky, ry = k(sy)
    a = np.apply_along_axis(lambda v: np.convolve(np.pad(v, rx, mode='edge'), kx, mode='valid'), 1, a)
    return np.apply_along_axis(lambda v: np.convolve(np.pad(v, ry, mode='edge'), ky, mode='valid'), 0, a)

def shrink(m, r): return np.asarray(Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(2 * r + 1))) > 0

HAZY = ('night',)              # skies that are cloud or haze from edge to edge

def sm(v):
    v = np.clip(v, 0, 1); return v * v * (3 - 2 * v)

def variant(D, rng, flip, sx, sy, yoff, shift, amp):
    """A reshaped copy of the sky D: returns a sampler (apply it to D or to a
    weight map). Wraps sideways."""
    H_, W_ = D.shape[:2]
    yy, xx = np.mgrid[0:H_, 0:W_].astype(np.float64)
    def noise(sx_, sy_):
        n = blur(rng.standard_normal((H_, W_)), sx_, sy_); return n / (np.abs(n).max() + 1e-9)
    xs = (xx - W_ / 2) / sx + W_ / 2 + shift + noise(70, 30) * amp
    if flip: xs = W_ - 1 - xs
    ys = np.clip((yy - yoff - H_ * 0.4) / sy + H_ * 0.4 + noise(70, 30) * amp * 0.45, 0, H_ - 1.001)
    xs %= W_
    x0 = np.floor(xs).astype(int); fx = xs - x0; x1 = (x0 + 1) % W_
    y0 = np.floor(ys).astype(int); fy = ys - y0; y1 = y0 + 1
    def samp(A):
        if A.ndim == 3: return np.dstack([samp(A[..., c]) for c in range(A.shape[2])])
        return (A[y0, x0] * (1 - fx) + A[y0, x1] * fx) * (1 - fy) + (A[y1, x0] * (1 - fx) + A[y1, x1] * fx) * fy
    return samp

def hazy_detail(a, base, far, lum, t, rng, xx, yy):
    """REJECTED (Dec 2026), kept for the record: the result was a patchwork of
    blocks with visible edges, and the moonlit / sunlit clouds turned up
    copied elsewhere in the sky. Evening and night need a PAINTED sky.
    Evening and night: the sky is cloud from edge to edge, so nothing is
    'completed' behind a frame or a palm (row-wise completion drew mounds,
    blocks and blurs). What is hidden is simply MORE SKY: it is filled with
    the same sky reshaped (variant), and the join is an irregular cross-fade
    between two real cloud textures, never a fade to nothing and never a
    straight line."""
    ok = blur(far.astype(np.float64), 5, 5) > 0.62
    okf = ok.astype(np.float64)
    if t == 'night':
        # the night sky has no clear patches: its base is the sky's own broad
        # tone; close to the MOON a much tighter one, so the moon, its halo
        # and the lit cloud round it stay where they are (they are light, not
        # cloud) and only fine texture drifts across them
        def wb(sx_, sy_):
            den = blur(okf, sx_, sy_)
            return np.dstack([blur(a[..., c] * okf, sx_, sy_) for c in range(3)]) / np.maximum(den, 1e-4)[..., None], den
        wide, den = wb(70, 16); tight, _ = wb(7, 7)
        base = np.where((den > 0.02)[..., None], wide, base)
        near = sm(1 - np.hypot(xx - MOON[0], yy - MOON[1]) / 190.0)[..., None]
        base = base * (1 - near) + tight * near
        disc = (np.hypot(xx - MOON[0], yy - MOON[1]) < 48) & (lum > 95)
        dm = np.clip(blur(disc.astype(np.float64), 2, 2) * 1.6, 0, 1)[..., None]
        base = base * (1 - dm) + a * dm
    else:
        # toward the setting SUN the same: the glare is light, it stays put
        near = sm(1 - np.hypot(xx - 1670, yy - 168) / 300.0)[..., None]
        tight = np.dstack([blur(a[..., c], 9, 9) for c in range(3)])
        base = base * (1 - near) + tight * near
    d = (a - base) * okf[..., None]
    if GLOW.get(t):
        lumd = d @ [0.3, 0.59, 0.11]
        gx = sm((xx - 1250) / 420.0)
        d = d / (1 + GLOW[t] * gx * np.clip(lumd / 13.0, 0, 1))[..., None]
    d *= np.clip((skyline(xx) - yy - 6) / 26.0, 0, 1)[..., None]          # nothing drifts along the horizon itself
    n = blur(rng.standard_normal(okf.shape), 22, 22); n /= np.abs(n).max()
    w = sm((blur(okf, 12, 12) + 0.22 * n - 0.5) / 0.3) * np.clip(blur(okf, 3, 3) * 3 - 2, 0, 1)
    acc = d * w[..., None]; cov = w.copy()
    for prm in ((True, 1.2, 1.0, 0, 560, 26), (False, 0.85, 1.1, 4, 1010, 30), (True, 1.0, 0.92, -4, 250, 30), (False, 1.3, 1.0, 0, 1330, 28)):
        v = variant(d, rng, *prm)
        acc += (1 - cov)[..., None] * v(d * w[..., None]); cov += (1 - cov) * v(w)
    # periodic sideways, so the reshaped copies (which wrap) have no seam
    e = np.clip(np.minimum(xx, a.shape[1] - 1 - xx) / 140.0, 0, 1)[..., None]
    return acc * e + np.roll(acc, a.shape[1] // 2, 1) * (1 - e), base

def skyline(x):
    """Lowest sky row: the ridge in the left window, the sea horizon elsewhere."""
    return np.where(x < 560, np.interp(x, [270, 515], [146, 182]), 184)

NIGHT_LUM = np.asarray(Image.open(os.path.join(ROOT, 'code', 'public', 'desk-scene-night.webp')).convert('L').crop((0, 0, W, SKY_H))).astype(np.float64)

def main():
    prev = sys.argv[sys.argv.index('--preview') + 1] if '--preview' in sys.argv else None
    out = os.path.join(ROOT, 'code', 'public', 'sky')
    yy, xx = np.mgrid[0:SKY_H, 0:W]
    # (evening and night are NOT generated: see hazy_detail's verdict)
    # (evening is run for its BASE (the empty sky) and MASK only: sky-sprites.ts draws its clouds; its detail strip is not used)
    for t in ('morning', 'afternoon', 'evening'):
        a = np.asarray(Image.open(os.path.join(ROOT, 'code', 'public', f'desk-scene-{t}.webp')).convert('RGB').crop((0, 0, W, SKY_H))).astype(np.float64)
        glass = np.asarray(Image.open(os.path.join(ROOT, 'code', 'public', 'glass', f'mask-{t}.png')).convert('RGBA').resize((W, 941)))[:SKY_H, :, 3] > 200
        # the top few rows of the glass mask are empty (the frame's shade): the
        # sky layer must reach the very top, or a strip of the still picture
        # stays there and cuts every cloud along a line (Robb saw it)
        glass[:16] = glass[16]
        lum = a @ [0.3, 0.59, 0.11]
        r, g, b = a[..., 0], a[..., 1], a[..., 2]
        # What is in front of the sky is decided by GEOMETRY, not by colour:
        # the palm crowns' outlines and the trunk columns (as the palm layers
        # have them), the glass mask, the skyline. Colour tests (bright = sky)
        # threw out the dark bodies of the evening clouds and the deep blue at
        # the top of the mid-day sky; every such hole was then "filled", row by
        # row: streaks, boxes and a pale band along the top (Robb's list).
        crowns = Image.new('L', (W, SKY_H), 0)
        for key, ((l_, t_, w_, h_), pts) in PP.LAYERS.items():
            L_, T_, Wd, Ht = l_ / 100 * W, t_ / 100 * 941, w_ / 100 * W, h_ / 100 * 941
            ImageDraw.Draw(crowns).polygon([(L_ + float(q.split(',')[0]) * Wd, T_ + float(q.split(',')[1]) * Ht) for q in pts.split()], fill=255)
        palm = np.asarray(crowns.filter(ImageFilter.MaxFilter(11))) > 0
        for tp in PP.TRUNKS:
            ys_ = np.array([q[1] for q in tp]); xs_ = np.array([q[0] for q in tp])
            palm |= (np.abs(xx - np.interp(yy, ys_, xs_)) <= 13) & (yy >= ys_[0] - 20)
        notpalm = ~palm & (lum > (10 if t == 'night' else 38))                       # (+ anything black: a frame's soft edge)
        sky = glass & (yy < skyline(xx)) & notpalm
        sky = shrink(sky, 3)
        far = shrink(glass & (yy < skyline(xx)) & notpalm, 6)
        # the glass mask takes in a few px of the curtain's bright, soft edge:
        # read as cloud, that edge (and its reflection) became a pale stripe
        # running down beside the curtain. Nothing within 12 px of it counts.
        near_curtain = (xx < 370) & ~shrink(glass, 12)
        far &= ~near_curtain; sky &= ~near_curtain
        # CLEAR sky among them: by day the darker pixels (clouds are white); in
        # the evening the brighter ones (the clouds are dark-bodied), in blocks
        clear = np.zeros_like(sky)
        for y0 in range(0, SKY_H, 10):
            for x0 in range(0, W, 90):
                s_ = sky[y0:y0 + 10, x0:x0 + 90]
                if s_.sum() < 30: continue
                l_ = lum[y0:y0 + 10, x0:x0 + 90]
                th = np.percentile(l_[s_], 60 if t == 'evening' else 30)
                # (evening: the MIDDLE of the range, neither the dark cloud bodies nor the glare. Taking the brightest made the empty sky paler than the photo, and the palm layers, which carry the photo's own sky round their fronds, stood out as orange patches)
                clear[y0:y0 + 10, x0:x0 + 90] = s_ & (((l_ >= np.percentile(l_[s_], 35)) & (l_ <= np.percentile(l_[s_], 72))) if t == 'evening' else (l_ <= th + 2))
        cw = clear.astype(np.float64)
        base = None
        for sx, sy in ((110, 16), (260, 30), (700, 60)):
            den = blur(cw, sx, sy)
            est = np.dstack([blur(a[..., c] * cw, sx, sy) for c in range(3)]) / np.maximum(den, 1e-5)[..., None]
            base = est if base is None else np.where((have > 0.22)[..., None], base, est)
            have = den if base is est else np.maximum(have, den)
        # (by day only lightly: smoothed 160 px sideways, the morning's left pane came out 10 levels too pale, a wash with a visible edge beside the curtain)
        sxb = 60 if t == 'evening' else 45
        base = np.dstack([blur(base[..., c], sxb, 8) for c in range(3)])     # (very smooth sideways: under the big evening cloud the estimate was a dark smudge)
        # ---- what the clouds add to the clear sky ----
        d = a - base
        # In CLEAR sky the detail must be exactly nothing. The estimate is never
        # perfect, and a 3-6 level difference over a whole pane drifted across
        # the window as a faint pane-shaped box with visible edges (cuts). The
        # local average of the detail over clear sky is taken out.
        den_ = blur(cw, 25, 25)
        bias = np.dstack([blur(d[..., c] * cw, 25, 25) for c in range(3)]) / np.maximum(den_, 1e-3)[..., None]
        d = d - bias * (den_ > 0.05)[..., None]
        # (the safe area with a SMOOTH outline: the fills below work row by
        # row from its edges, and a ragged edge, a palm crown's, gave every row
        # a different fill: streaks)
        ok = blur(far.astype(np.float64), 5, 5) > 0.62
        d = d * ok[..., None]
        # 1. Clouds are CONTINUED behind whatever splits them (a window frame,
        #    the post, a palm crown: gaps up to GAP px on a row). The hidden
        #    part is rebuilt from the cloud itself (see below).
        # 1b. Behind something WIDE (the curtain, the monitor) a cloud is not
        #    cut off either: it is reflected in the edge and tapers away over
        #    REACH px, so it ends as a cloud ends, not along the curtain's line.
        # Nothing is 'completed' behind a frame any more (reflecting clouds into
        # the gaps row by row left flat-bottomed clouds and patches with
        # straight sides: cuts). Instead, how much of a cloud is left simply
        # falls from all of it, 25 px inside the visible sky, to none at the
        # edge of whatever hides it, in EVERY direction (the monitor's top edge
        # included), and the erosion below turns that into a natural ragged end.
        wt = sm((blur(ok.astype(np.float64), 16, 16) - 0.5) * 2) * ok
        wt = wt * np.clip(np.minimum(xx, W - 1 - xx) / 70.0, 0, 1)          # (the scene's own left / right ends too)
        # ... along an IRREGULAR line: the things that hide clouds are straight
        # (frames, the monitor's top), and a cloud dying along a straight line
        # still reads as cut. Noise bends the line by up to ~12 px.
        nz = blur(np.random.default_rng(7).standard_normal(wt.shape), 9, 9); nz /= np.abs(nz).max()
        wt = np.clip(wt + 1.1 * nz * 4 * wt * (1 - wt), 0, 1)
        rho = blur(np.abs(d @ [0.3, 0.59, 0.11]), 5, 5)
        rho = rho / max(1e-6, np.percentile(rho[rho > 1.0], 92) if (rho > 1.0).any() else 1.0)
        thr = (1 - wt) * 1.05 - 0.14
        keep = np.clip((rho - thr) / 0.14, 0, 1)
        keep = keep * keep * (3 - 2 * keep)
        keep = keep * sm(wt / 0.3)                         # the densest cloud too is gone by the edge itself (it was cut along the pane's outline)
        keep = keep * sm(rho / 0.1)                        # and what is not cloud at all (faint haze, noise) is nothing
        # (By day only: white clouds on a clean sky erode well. The evening sky
        # is low-contrast haze from edge to edge, and eroding that left flat
        # cut-out blobs with hard outlines, worse than a fade. There the
        # dwindling cloud fades. Neither is as good as a painted sky would be.)
        d = d * (wt if t == 'evening' else keep)[..., None]
        soft = (wt > 0.02).astype(np.float64)[..., None]   # where there is cloud information at all (the rest is a hole to fill)
        soft = np.dstack([np.clip(blur(soft[..., 0], 8, 8) * 2 - 1, 0, 1)])
        # 3. In the evening the clouds toward the sun are lit far brighter than
        #    the rest. That light belongs to the PLACE, not the cloud: it is
        #    divided out here and put back by the page according to where the
        #    cloud is at that moment (GLOW; = sky-clouds.ts), so a bright cloud
        #    from beside the sun does not cross the whole sky still glowing.
        if GLOW.get(t):
            lumd = d @ [0.3, 0.59, 0.11]
            gx = np.clip((xx - 1250) / 420.0, 0, 1); gx = gx * gx * (3 - 2 * gx)
            lit = np.clip(lumd / 13.0, 0, 1)
            d = d / (1 + GLOW[t] * gx * lit)[..., None]
        # 4. The holes are then filled with clouds from elsewhere at the same
        #    height (the mirrored sky), so no stretch of the strip is empty and
        #    as many clouds come in from the left as the picture has.
        #    (Shifted, not mirrored: with a mirror the sky was visibly symmetric.)
        if t != 'evening':
            # by day a cloud only ever brightens the sky: anything darker is a
            # leak from a frame or the monitor's edge (it showed as dark dashes)
            lumd = d @ [0.3, 0.59, 0.11]
            # (small negatives stay: they are the clear sky itself being a touch darker than the estimate)
            d = d * np.clip(1 + (lumd + 12) / 8.0, 0, 1)[..., None]
        BS = 1 if t in HAZY else 5                          # (evening / night: full size, the base holds the sun's glare and the moon itself)
        rng = np.random.default_rng({'morning': 11, 'afternoon': 12, 'evening': 13, 'night': 14}[t])
        if t in HAZY:
            d, base = hazy_detail(a, base, far, lum, t, rng, xx, yy)
        else:
            edge = np.clip(np.minimum(xx, W - 1 - xx) / 70.0, 0, 1)[..., None]
            d = d * edge
            # What a frame, a palm or the curtain hides is left as CLEAR SKY. Filling
            # those holes with clouds from elsewhere put a cut along each hole's
            # edge, which then drifted across the window (Robb: no cuts, EVER).
            # The day sky is scattered cloud, so a clear stretch is natural.
            d = d * np.clip(np.minimum(xx, W - 1 - xx) / 40.0, 0, 1)[..., None]
        # The strip is THREE scenes long and no two stretches of it are alike
        # (Robb: no obvious cloud reel): the scene's sky, then two skies made
        # from it, each stretched or squeezed, shifted, some mirrored, and bent
        # by a smooth random warp, so every cloud keeps the scene's style and
        # colour but has its own shape. At 2.2 px/s the whole strip takes ~38
        # minutes to come round. Tiles cross-fade over 200 px where they meet.
        tiles = [d,
                 variant(d, rng, True, 0.72, 1.22, 9, 930, 46)(d),
                 variant(d, rng, False, 1.5, 0.82, -9, 410, 50)(d)]      # (strongly reshaped: milder ones left clouds Robb called 'too similar')
        O = 100; strip = np.zeros((SKY_H, 3 * W, 3))
        ramp = np.clip(np.arange(W + 2 * O) / (2.0 * O), 0, 1); wgt = np.minimum(ramp, ramp[::-1])[None, :, None]
        for k_, T in enumerate(tiles):
            ext = np.concatenate([T[:, -O:], T, T[:, :O]], 1) * wgt
            cols = (np.arange(-O, W + O) + k_ * W) % (3 * W)
            np.add.at(strip, (slice(None), cols), ext)
        # TWO LAYERS that drift at different speeds (Robb): each whole cloud goes
        # to one of them: the high ones (overhead, nearer) to the FAST layer, the
        # ones low toward the horizon (far away) to the SLOW layer, a few of the
        # middle ones either way. So the clouds pass one another, the sky never
        # shows the same arrangement twice, and no cloud is ever sheared (a
        # layer boundary by height alone would cut through clouds).
        ls = np.abs(strip @ [0.3, 0.59, 0.11])
        sm_ = np.asarray(Image.fromarray((np.clip(blur(ls, 3, 3) / 3.0, 0, 1) * 255).astype(np.uint8)).resize((3 * W // 4, SKY_H // 4), Image.BILINEAR)) > 90
        # (grown by ~28 px before labelling: pieces of one cloud, and clouds that
        # touch, must end up in the SAME layer, or the layer split cuts them)
        sm_ = np.asarray(Image.fromarray((sm_ * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(15))) > 0
        lab = np.zeros(sm_.shape, int); fast = np.zeros(sm_.shape, bool); n_ = 0
        from collections import deque
        for sy_, sx_ in zip(*np.nonzero(sm_)):
            if lab[sy_, sx_]: continue
            n_ += 1; lab[sy_, sx_] = n_; q = deque([(sy_, sx_)]); cells = [(sy_, sx_)]
            while q:
                y_, x_ = q.popleft()
                for dy_, dx_ in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    ny, nx = y_ + dy_, (x_ + dx_) % sm_.shape[1]
                    if 0 <= ny < sm_.shape[0] and sm_[ny, nx] and not lab[ny, nx]:
                        lab[ny, nx] = n_; q.append((ny, nx)); cells.append((ny, nx))
            cy_ = np.mean([c[0] for c in cells]) * 4
            if cy_ < 52 or (cy_ < 84 and rng.random() < 0.4):
                ys2, xs2 = zip(*cells); fast[ys2, xs2] = True
        # (the grown regions never touch each other, so every cloud pixel is wholly in one layer)
        wf = np.clip(blur(np.asarray(Image.fromarray((fast * 255).astype(np.uint8)).resize((3 * W, SKY_H), Image.BILINEAR)).astype(np.float64) / 255, 3, 3), 0, 1)[..., None]
        print(t, 'clouds:', n_, 'fast share of cloud:', round(float((ls * wf[..., 0]).sum() / max(ls.sum(), 1)), 2))
        both = np.concatenate([strip * wf, strip * (1 - wf)], 0)      # fast layer on top, slow layer under it (= sky-clouds.ts)
        Image.fromarray(np.clip(128 + both, 0, 255).astype(np.uint8)).resize((4096, 2 * SKY_H), Image.LANCZOS).save(os.path.join(ROOT, 'artifacts', 'retired', 'sky-clouds', f'detail-{t}.webp'), 'webp', quality=92, method=6)
        Image.fromarray(base.clip(0, 255).astype(np.uint8)).resize((W // BS, SKY_H // BS), Image.LANCZOS).save(os.path.join(out, f'base-{t}.png'), optimize=True)
        m = (glass & (yy < skyline(xx))).astype(np.float64)
        # The glass mask stops several px SHORT of the curtain (it was traced
        # conservatively), which left a strip of the still photo between the
        # curtain and the moving sky: a gap no cloud ever entered (Robb: "you
        # still have a fucking gap"). The sky is carried on to the curtain's
        # real edge, found in the NIGHT scene, where the lamp-lit curtain is
        # bright and the sky beside it dark, so the edge is unmistakable.
        for y in range(SKY_H):
            g_ = np.nonzero(m[y, :520] > 0.5)[0]
            if not len(g_): continue
            x = g_[0]
            while x > 200 and NIGHT_LUM[y, x - 1] < 46: x -= 1
            m[y, x - 3:g_[0]] = 1.0                        # (3 px onto the curtain's soft edge: the layer's own soft edge then ends ON the curtain, with no sliver of still sky between)
        # (and to the monitor's right edge, x 1086: the glass mask stops ~20 px short of it there, a block of still, cloudless sky beside palm 1's skirt)
        m[:150, 1089:1112] = 1.0
        hard = m > 0.5
        m = np.clip(blur(m, 1.2, 1.2), 0, 1) * np.clip((skyline(xx) - yy) / 12.0, 0, 1)
        # along the CURTAIN the layer eases in over ~12 px, from 3 px inside the
        # glass mask's edge: the sheer fabric's edge is soft and uneven in the
        # photo, and a crisp layer edge there showed as a pale line with notches
        # (TIGHT: 1 px in, ~4 px soft. Eased in over 12 px it left a strip of the still photo beside the curtain, and bits of the photo's own cloud sat in it as white knobs)
        cur = np.clip(blur(shrink(hard, 1).astype(np.float64), 1.6, 1.6) * 2 - 1, 0, 1)
        m = np.where(xx < 345, np.minimum(m, cur), m)
        Image.fromarray((m * 255).astype(np.uint8)).save(os.path.join(ROOT, 'artifacts', 'working', 'sky', f'mask-{t}.png'), optimize=True)
        print(t, [os.path.getsize(os.path.join(out, f'{n}-{t}.{e}')) for n, e in (('detail', 'webp'), ('base', 'png'), ('mask', 'png'))])
        if prev:
            for s_ in (0, 420):
                sh = np.roll(strip, s_, 1)[:, :W]
                comp = np.where(m[..., None] > 0, a * (1 - m[..., None]) + (base + sh) * m[..., None], a)
                Image.fromarray(comp.clip(0, 255).astype(np.uint8)).save(os.path.join(prev, f'sky-{t}-{s_}.png'))

if __name__ == '__main__':
    main()
