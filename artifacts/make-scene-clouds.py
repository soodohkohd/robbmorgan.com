#!/usr/bin/python3
"""Each scene's OWN clouds as sprites, for the drifting sky (sky-sprites.ts).

Robb (Dec 21 2026): the recoloured mid-day clouds read as cartoon versions;
the moving clouds must be made from each scene's original look. So every
sprite here is the photo's own pixels, untouched (colour, light and all), at
its own size. Only the matte is computed:

  1. the CLEAR sky of the scene is estimated (a very wide, flat blur of the
     pixels that agree with it, repeated a few times; palms and frames are
     left out by darkness and by the sky mask);
  2. alpha = how far a pixel is from that clear sky, in colour (soft), with
     cloud interiors closed up (a sunset cloud passes through the sky's own
     colour between its lit rim and its dusky body);
  3. each cloud is a hand-picked box of open sky, faded on the sides where
     the box passes through cloud or meets a frame.

The colour is NOT un-mixed from the sky (that needs the cloud's true colour,
which is what earlier tries guessed wrong: boxes, blue patches). A half-clear
edge pixel keeps its share of the sky it was photographed against, and the
sprite is drawn over nearly the same sky, so it sits in it as it did.

Writes artifacts/working/sky/<set>-<n>.png and prints the sizes for SETS.

--cloudless <time> ALSO writes the served scene, code/public/desk-scene-<time>.webp,
as a copy of the original with its clouds taken out (Robb: the main background
in code/ is the original WITHOUT clouds, the clouds are layered over it; the
originals in artifacts/ are never edited). Inside REMOVE's boxes every pixel
the matte calls cloud (grown a little, soft) is replaced by the clear sky
estimated for that spot; nothing else in the picture is touched.
Left out on purpose: the small cloud at the top of the mid-day left window
(its patch of sky is a deeper blue than anywhere it would drift: a blue box)
and the dusky bank in the evening's left window (cut by curtain and frame,
its matte carried a slab of sky).
usage: make-scene-clouds.py [--preview FILE]
"""
import os, sys
import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUB = os.path.join(ROOT, 'code', 'public'); WORK = os.path.join(ROOT, 'artifacts', 'working')
# set name, scene, [(x0, y0, x1, y1), (fade l, t, r, b)]
SCENES = {
    # morning: very few clouds in the picture, one long soft bank low in the left window (the wisp above it is too faint to lift: it came out as a box)
    # (pale on a pale sky, so the matte is keyed far more finely: MATTE below)
    'cloud-m': ('morning', [
        ((292, 68, 486, 110), (26, 5, 16, 6)),       # the long soft bank
    ]),
    'cloud-a': ('afternoon', [
        ((682, 20, 822, 60), (8, 5, 8, 5)),          # the small pair
        ((596, 50, 738, 113), (22, 5, 24, 6)),       # left part of the bank
        ((712, 56, 928, 113), (24, 5, 14, 6)),       # right part of the bank
        ((922, 86, 1008, 113), (8, 5, 8, 6)),        # the small one on the right
        ((590, 48, 1010, 114), (18, 5, 8, 6)),       # the whole bank, as it is in the picture
        ((346, 68, 494, 113), (14, 5, 14, 8)),       # the cumulus in the left window
    ]),
    'cloud-v': ('evening', [
        ((571, 2, 690, 64), (56, 3, 14, 14)),         # the cluster at the frame
        ((684, 32, 924, 95), (50, 5, 10, 12)),        # the long bank
        ((905, 45, 1046, 80), (8, 5, 8, 5)),         # the cloud on its right
        ((772, 0, 862, 32), (8, 3, 8, 5)),           # the small one at the top
        ((572, 70, 668, 104), (44, 9, 22, 6)),       # the lower cluster on the left
        ((664, 92, 870, 116), (14, 4, 14, 4)),       # low streaks
        ((868, 98, 994, 116), (10, 4, 10, 4)),       # low streaks, right
    ]),
}

def g1(a, s, ax):
    r = int(s * 3) + 1; k = np.exp(-0.5 * (np.arange(-r, r + 1) / s) ** 2); k /= k.sum()
    return np.apply_along_axis(lambda v: np.convolve(np.pad(v, r, mode='edge'), k, mode='valid'), ax, a.astype(float))
gf = lambda a, sx, sy: g1(g1(a, sy, 0), sx, 1)
sm = lambda v: (lambda t: t * t * (3 - 2 * t))(np.clip(v, 0, 1))

# (floor, range) of the colour distance that counts as cloud
MATTE = {'morning': (2.5, 10)}

# how much of the faint end of the matte is dropped: the evening sky is hazy between its clouds, and
# that haze, carried along in a sprite, shows as a pale block against a different part of the sky
CUT = {'evening': (0.34, 0.5)}

# scenes whose cloud colour is un-mixed from the sky at the soft edges
UNMIX = ('afternoon',)

def matte(t):
    # (always from the ORIGINAL in artifacts/, never edited: the served copy of a scene may have its clouds taken out)
    C = np.asarray(Image.open(os.path.join(ROOT, 'artifacts', f'background-{t}.png')).convert('RGB').crop((0, 0, 1670, 200))).astype(float)
    m = np.asarray(Image.open(os.path.join(WORK, 'sky', f'mask-{t}.png')).convert('L')).astype(float) / 255 > 0.5
    lum = C @ np.array([0.3, 0.59, 0.11])
    dark = gf((lum < np.percentile(lum[m], 12) * 0.62).astype(float), 3, 3) > 0.05
    sky = m & ~dark
    clear = sky.copy()
    for thr in (60, 44, 32, 24, 18, 14):
        w = gf(clear.astype(float), 150, 7) + 1e-6
        B = np.dstack([gf(C[..., c] * clear, 150, 7) / w for c in range(3)])
        d = np.sqrt(((C - B) ** 2).sum(-1))
        clear = sky & (d < thr)
    if t in UNMIX:
        # White clouds on blue (mid-day): COVERAGE, not just "differs from the sky". A pixel's coverage is how far
        # it has gone from its sky toward cloud white; then the inside of each cloud is closed to solid (its grey
        # shading is cloud, not thin cloud). Only the outermost pixel or two, really half sky in the photo, stay
        # partial. (Calling everything that differs solid left those rim pixels solid AND sky-tinted: an outline;
        # trimming them away afterwards ate the clouds down to wisps. Both tried, both rejected.)
        dmax = np.sqrt(((np.array([250.0, 252, 255]) - B) ** 2).sum(-1))
        cov = np.clip((d - 6) / np.maximum(dmax - 6, 30), 0, 1)
        a = np.maximum(cov, np.clip((gf(cov, 2.5, 2.5) - 0.42) / 0.3, 0, 1))
        return C, gf(a, 0.6, 0.6), B
    lo, rng = MATTE.get(t, (8, 24))
    a = np.clip((d - lo) / rng, 0, 1)
    if t == 'evening':                                                     # interiors closed (only where a cloud passes through the sky's own colour: on white
        a = np.maximum(a, np.clip((gf(a, 3.5, 3.5) - 0.6) / 0.25, 0, 1))   # clouds it also made the half-clear rim solid, a blue outline round each cloud)
    return C, gf(a, 0.7, 0.7), B

# where a scene's clouds are (scene px), for --cloudless
REMOVE = {'morning': [(286, 0, 522, 150)]}

def cloudless(t, out=None):
    src = Image.open(os.path.join(ROOT, 'artifacts', f'background-{t}.png')).convert('RGB')
    full = np.asarray(src).astype(float)
    if t not in REMOVE:
        # Mid-day, evening, night: cloud all over the sky, behind the palms too.
        # The copy gets exactly the sky the page draws when it runs: the empty
        # sky (sky/base-<t>.png, as the sprite canvas stretches it) through the
        # sky mask, with the fronds and trunks kept by the frond matte the palm
        # covers use. So a scene swap shows no clouds, then the moving ones.
        base = np.asarray(Image.open(os.path.join(PUB, 'sky', f'base-{t}.png')).convert('RGB').resize((1670, 200), Image.BICUBIC)).astype(float)
        m = np.asarray(Image.open(os.path.join(WORK, 'sky', f'mask-{"evening" if t == "night" else t}.png')).convert('L')).astype(float) / 255
        F = np.asarray(Image.open(os.path.join(WORK, 'sky-plane', f'fronds-{t}.png')).convert('RGBA'))[:200, :, 3].astype(float) / 255
        F[:, :1020] = 0; F[:, 1480:] = 0                           # (the matte only means something over the palms)
        # (never over the window frames: the mask's soft edge runs a little into them, and painting sky there
        #  blurred the frame's edge and stepped its line. Dark pixels within 8 px of the mask's end are left as they are)
        gone = m[100] < 0.02
        near = np.array([gone[max(0, x - 8):x + 9].any() for x in range(m.shape[1])])
        # (the threshold is set from the scene's OWN sky brightness: a fixed 150 was right for mid-day but sits inside the
        #  evening sky, lum ~150-170, so beside the left window frame and the curtain's edge the sky was only half
        #  repainted there: patches of the old clouds, odd shading on first load. Robb, Dec 21)
        lum0 = full[:200] @ np.array([0.3, 0.59, 0.11]); S0 = np.median(lum0[m > 0.9])
        fk = np.clip((lum0 - 0.35 * S0) / (0.25 * S0), 0, 1) if t != 'night' else np.clip((lum0 - 22) / 8, 0, 1)
        m = m.copy(); m[:, near] *= fk[:, near]
        k = (m * (1 - F))[..., None]
        full[:200] = full[:200] * (1 - k) + base * k
        if t == 'night':
            # NO BRIGHTNESS BEHIND THE CURTAIN at night (Robb, Dec 21): in the picture the night sky glows blue through
            # the sheer curtain, down to the ridge behind it. In the copy that glow is taken out: every bluish pixel of
            # the curtain (the sky seen between the threads; the threads themselves are warm) is turned to the
            # curtain's own dim warm tone and darkened, the bluer the more. The open sky right of the curtain (the sky
            # mask) and everything not blue is left as it is.
            reg = full[:230, :330].copy()
            kb = np.clip((reg[..., 2] - reg[..., 0] + 6) / 30.0, 0, 1)
            sm_ = np.zeros((230, 330)); sm_[:200] = m[:200, :330]; sm_[200:] = m[199, :330]
            # (only LEFT of the curtain's leaning edge: a line fitted through where the sky mask begins on each row and
            #  carried on below it. Without this the strip of open sky under the mask, beside the curtain, was darkened
            #  too: a dark block above the hills.)
            rows = [y for y in range(10, 150) if (m[y, :330] > 0.5).any()]
            ex = np.polyfit(rows, [int(np.argmax(m[y, :330] > 0.5)) for y in rows], 1)
            edge = np.polyval(ex, np.arange(230))[:, None]
            kb = kb * np.clip((edge - 3 - np.arange(330)[None, :]) / 4.0, 0, 1)
            kb = gf(kb * np.clip(1 - gf(sm_, 2.5, 2.5) * 4, 0, 1), 1.0, 1.0)[..., None]
            lum_ = (reg @ np.array([0.3, 0.59, 0.11]))[..., None]
            full[:230, :330] = (reg * (1 - kb) + lum_ * np.array([1.12, 1.0, 0.84]) * kb) * (1 - 0.52 * kb)   # (0.52: the sheer part ends as dark as it is BELOW the ridge. At 0.66 it was darker than that, a dark band down the curtain in a night storm)
        img = Image.fromarray(np.clip(full, 0, 255).round().astype(np.uint8))
        img.save(out) if (out or '').endswith('.png') else img.save(out or os.path.join(PUB, f'desk-scene-{t}.webp'), 'webp', quality=85, method=6)
        if not out:
            # ... and the palm clean plate (a crop of the scene with the crowns painted
            # out, artifacts/make-palm-plates.py) gets the same empty sky, or in the
            # weathers that do not run the drifting sky (storm, fog) its box would show
            # the old clouds cut off at its edges. palm3a / palm3b textures: rerun
            # palm3a_textures() / palm3b_textures() of make-palm-plates.py afterwards.
            x0, y0, x1, y1 = 1030, 0, 1530, 440
            pp = os.path.join(PUB, f'palm-plate-{t}.webp')
            plate = np.asarray(Image.open(pp).convert('RGB')).astype(float)
            mm = m[:200, x0:x1, None]
            plate[:200] = plate[:200] * (1 - mm) + base[:, x0:x1] * mm
            Image.fromarray(np.clip(plate, 0, 255).round().astype(np.uint8)).save(pp, 'webp', quality=88, method=6)
        return print('cloudless', t, '->', out or f'code/public/desk-scene-{t}.webp')
    C, A, B = matte(t)
    m = np.asarray(Image.open(os.path.join(WORK, 'sky', f'mask-{t}.png')).convert('L')).astype(float) / 255
    a = np.clip(gf(A, 3, 3) * 2.6, 0, 1); a = a * a * (3 - 2 * a)
    box = np.zeros_like(a)
    for x0, y0, x1, y1 in REMOVE[t]:
        yy, xx = np.mgrid[0:200, 0:1670]
        box = np.maximum(box, ((xx >= x0) & (xx < x1) & (yy >= y0) & (yy < y1)).astype(float))
    a = a * gf(box, 4, 4) * (gf(m, 1.2, 1.2) > 0.97)          # (not the soft edge pixels of the frame and curtain: replaced with sky, the frame's edge showed small steps)
    full[:200] = C * (1 - a[..., None]) + B * a[..., None]
    img = Image.fromarray(np.clip(full, 0, 255).round().astype(np.uint8))
    img.save(out or os.path.join(PUB, f'desk-scene-{t}.webp'), 'webp', quality=85, method=6) if not (out or '').endswith('.png') else img.save(out)
    print('cloudless', t, '->', out or f'code/public/desk-scene-{t}.webp')

def main():
    if '--cloudless' in sys.argv:
        i = sys.argv.index('--cloudless')
        return cloudless(sys.argv[i + 1], sys.argv[i + 2] if len(sys.argv) > i + 2 else None)
    prev = sys.argv[sys.argv.index('--preview') + 1] if '--preview' in sys.argv else None
    rows = []
    for name, (t, boxes) in SCENES.items():
        C, A, B = matte(t); sizes = []
        strip = np.clip(B, 0, 255)[:130].copy(); px = 20
        for i, ((x0, y0, x1, y1), (fl, ft, fr, fb)) in enumerate(boxes):
            yy, xx = np.mgrid[y0:y1, x0:x1]
            # (the fade line is bent by the cloud's own soft shape, so a side that is cut through cloud thins out unevenly, not along a ruler)
            bend = 0.55 + 0.9 * gf(A[y0:y1, x0:x1], 9, 9)
            w = sm((xx - x0) / fl * bend) * sm((x1 - 1 - xx) / fr * bend) * sm((yy - y0) / ft * bend) * sm((y1 - 1 - yy) / fb * bend)
            c0, c1 = CUT.get(t, (0.04, 0.96))
            al = sm((A[y0:y1, x0:x1] - c0) / c1) * w if t in CUT else np.clip((A[y0:y1, x0:x1] - c0) / c1, 0, 1) * w
            col = C[y0:y1, x0:x1]
            if t in UNMIX:
                # the sky's share taken back out of every pixel by its own coverage (see matte): a solid pixel
                # keeps its colour, shading and all; a half-covered rim pixel becomes the cloud's white at half
                # strength, so it blends into WHATEVER sky is behind it, anywhere in the sky (Robb's rule).
                a0 = np.clip(A[y0:y1, x0:x1], 0.15, 1)[..., None]
                col = np.clip((col - B[y0:y1, x0:x1] * (1 - a0)) / a0, col, 255)
            rgba = np.dstack([col, al * 255]).round().astype(np.uint8)
            Image.fromarray(rgba).save(os.path.join(WORK, 'sky', f'{name}-{i}.png'), optimize=True)
            sizes.append([x1 - x0, y1 - y0])
            if px + (x1 - x0) < 1670:      # preview: each sprite somewhere else on the clear sky
                yy0 = min(y0 + 6, 130 - (y1 - y0))
                reg = strip[yy0:yy0 + y1 - y0, px:px + x1 - x0]
                reg[:] = col * al[..., None] + reg * (1 - al[..., None]); px += x1 - x0 + 24
        print(name, sizes); rows.append(strip)
    if prev: Image.fromarray(np.vstack(rows).astype(np.uint8)).save(prev)

if __name__ == '__main__':
    main()
