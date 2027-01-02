#!/usr/bin/python3
"""Real clouds lifted off the MID-DAY scene as sprites (RGBA), for the
drifting sky (code/src/app/landing/sky-sprites/). The clouds above the
monitor are the only ones in the picture seen nearly whole; each is matted
off its sky (alpha = how far the pixel is from the clear-sky colour of its
row toward white), so it keeps its real shape and soft edge.
Writes artifacts/working/sky/cloud-<n>.png; prints the sizes for sky-sprites.ts.
usage: make-cloud-sprites.py [--preview FILE]"""
import os, sys
from PIL import Image
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MOON = (1574.5, 126, 16)               # the painted moon: centre x, y and radius (night scene px)
REG = (560, 0, 1060, 130)                 # the open sky above the monitor (scene px)
# (x0, y0, x1, y1) scene px, and how far each side fades (l, t, r, b): wide
# where the box passes through cloud, so a sprite never ends in a straight cut
BOXES = [
    ((682, 20, 822, 60), (8, 6, 8, 6)),          # the small pair
    ((596, 50, 738, 113), (24, 6, 26, 7)),       # left part of the bank
    ((712, 56, 928, 113), (26, 6, 14, 7)),       # right part of the bank
    ((922, 86, 1008, 113), (8, 6, 8, 7)),        # the small one on the right
]

def gb(a, s):
    r = int(s * 3) + 1; k = np.exp(-0.5 * (np.arange(-r, r + 1) / s) ** 2); k /= k.sum()
    return np.apply_along_axis(lambda v: np.convolve(np.pad(v, r, mode='edge'), k, mode='valid'), 0, a)

def main():
    a = np.asarray(Image.open(os.path.join(ROOT, 'code', 'public', 'desk-scene-afternoon.webp')).convert('RGB').crop(REG)).astype(np.float64)
    lum = a @ np.array([0.3, 0.59, 0.11])
    base = np.zeros_like(a)
    for y in range(a.shape[0]):
        blk = a[max(0, y - 4):y + 5, 20:].reshape(-1, 3); l_ = blk @ np.array([0.3, 0.59, 0.11])
        base[y] = blk[l_ <= np.percentile(l_, 15)].mean(0)
    base = np.dstack([gb(base[..., c], 6) for c in range(3)])
    lb = base @ np.array([0.3, 0.59, 0.11])
    al = np.clip((lum - lb - 4) / np.maximum(248 - lb, 12), 0, 1)
    col = np.clip((a - base * (1 - al[..., None])) / np.maximum(al[..., None], 0.06), 150, 255)
    sm = lambda v: (lambda t: t * t * (3 - 2 * t))(np.clip(v, 0, 1))
    od = os.path.join(ROOT, 'artifacts', 'working', 'sky'); sizes = []
    for i, ((x0, y0, x1, y1), (fl, ft, fr, fb)) in enumerate(BOXES):
        X0, X1 = x0 - REG[0], x1 - REG[0]
        yy, xx = np.mgrid[y0:y1, X0:X1]
        w = sm((xx - X0) / fl) * sm((X1 - 1 - xx) / fr) * sm((yy - y0) / ft) * sm((y1 - 1 - yy) / fb)
        A = np.clip((al[y0:y1, X0:X1] - 0.05) / 0.95, 0, 1) * w          # (the faint haze of the sky itself is not cloud: it showed as a box round the sprite)
        rgba = np.dstack([col[y0:y1, X0:X1], A * 255]).astype(np.uint8)
        Image.fromarray(rgba).save(os.path.join(od, f'cloud-{i}.png'), optimize=True)
        sizes.append([x1 - x0, y1 - y0])
        # the same cloud as the EVENING sees it (cloud-e-<n>.png): dusky body,
        # a little deep orange-gold on the thinner parts and the fringe. (Cutting
        # the evening photo's OWN clouds was tried, Dec 20: its sky is cloud and
        # haze everywhere, the matte came out as boxes and blue patches. Rejected.)
        L = col[y0:y1, X0:X1] @ np.array([0.3, 0.59, 0.11])
        b2 = lambda v: gb(gb(v, 2.6).T, 2.6).T
        L = b2(L * A) / np.maximum(b2(A), 1e-3)
        lo, hi = np.percentile(L[A > 0.3], 6), np.percentile(L[A > 0.3], 97)
        tt = (1 - np.clip((L - lo) / max(hi - lo, 1), 0, 1)[..., None]) ** 1.7
        tt = np.maximum(tt, (1 - b2(A)[..., None]) * 0.45)
        dark, mid, lit = np.array([112, 70, 62.0]), np.array([190, 112, 70.0]), np.array([240, 158, 84.0])
        ev = np.where(tt < 0.55, dark + (mid - dark) * (tt / 0.55), mid + (lit - mid) * ((tt - 0.55) / 0.45) ** 1.3)
        Ae = np.clip((A - 0.08) * 2.2, 0, 1)
        Image.fromarray(np.dstack([ev, Ae * 255]).astype(np.uint8)).save(os.path.join(od, f'cloud-e-{i}.png'), optimize=True)
        # NIGHT, two versions of the same cloud: cloud-d (as it is away from the
        # moon: barely lighter than the night sky, ~12,25,42, so it is hardly
        # seen) and cloud-n (moonlit: silver-blue, with the cloud's own shading).
        # The page shows the moonlit one only near the moon.
        t2 = np.clip((L - lo) / max(hi - lo, 1), 0, 1)[..., None]
        # (SOLID: it must hide the stars behind it, Robb; and almost exactly the sky's own dark, so the cloud itself is hardly seen)
        dk = np.array([13, 25, 42.0]) + np.array([5, 6, 8.0]) * t2
        Image.fromarray(np.dstack([dk, np.clip(A * 2.2, 0, 1) * 255]).astype(np.uint8)).save(os.path.join(od, f'cloud-d-{i}.png'), optimize=True)
        mn = np.array([50, 64, 92.0]) * (1 - t2) + np.array([198, 210, 232.0]) * t2 ** 1.2
        Image.fromarray(np.dstack([mn, np.clip(A * 1.3, 0, 1) * 255]).astype(np.uint8)).save(os.path.join(od, f'cloud-n-{i}.png'), optimize=True)
    print('sizes', sizes)
    # ---- NIGHT: the EMPTY night sky (sky/base-night.png). The photo's night
    # sky is painted cloud all over (a bank across the middle, lit ones round
    # the moon): left in, they sat still while the drifting ones moved (Robb:
    # "the clouds below the moon aren't moving"). So: the sky's own broad tone
    # (a wide weighted blur, the moon's disc left out of it), a soft glow round
    # the moon, and the moon's disc itself put back sharp.
    W_, H_ = 1670, 200
    na = np.asarray(Image.open(os.path.join(ROOT, 'code', 'public', 'desk-scene-night.webp')).convert('RGB').crop((0, 0, W_, H_))).astype(np.float64)
    wm = np.asarray(Image.open(os.path.join(od, 'mask-evening.png')).convert('L')).astype(np.float64) / 255
    yy, xx = np.mgrid[0:H_, 0:W_]
    rr = np.hypot(xx - MOON[0], yy - MOON[1])
    wgt = (wm > 0.9) * (rr > 30) * (na.sum(2) / 3 > 6)
    bl = lambda v: gb(gb(v, 16).T, 80).T
    den = bl(wgt.astype(np.float64))
    nb = np.dstack([bl(na[..., c] * wgt) for c in range(3)]) / np.maximum(den, 1e-4)[..., None]
    nb += (np.exp(-(rr / 26.0) ** 2) * 70 + np.exp(-(rr / 70.0) ** 2) * 26 + np.exp(-(rr / 170.0) ** 2) * 9)[..., None] * np.array([0.9, 0.97, 1.08])
    disc = sm((MOON[2] + 2.5 - rr) / 3.0)[..., None]
    nb = nb * (1 - disc) + na * disc
    Image.fromarray(nb.clip(0, 255).astype(np.uint8)).save(os.path.join(ROOT, 'code', 'public', 'sky', 'base-night.png'), optimize=True)
    if '--preview' in sys.argv:
        pv = Image.new('RGB', (1300, 170), (150, 185, 222)); x = 12
        for i in range(len(sizes)):
            im = Image.open(os.path.join(od, f'cloud-{i}.png')); im2 = im.resize((im.width * 2, im.height * 2), Image.LANCZOS)
            pv.paste(im2, (x, 16), im2); x += im2.width + 20
        pv.save(sys.argv[sys.argv.index('--preview') + 1])

if __name__ == '__main__':
    main()
