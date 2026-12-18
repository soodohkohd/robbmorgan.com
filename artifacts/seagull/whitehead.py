"""Paint out the gull's dark winter head spots (ear patch, crown smudges),
keeping the eyes. Works on the 360x320 perched sprite frames (RGBA)."""
from collections import deque
from PIL import Image, ImageFilter
import numpy as np


def blobs(mask):
    H, W = mask.shape; lab = np.zeros(mask.shape, np.int32); k = 0; out = []
    for y0, x0 in zip(*np.nonzero(mask)):
        if lab[y0, x0]: continue
        k += 1; q = deque([(y0, x0)]); lab[y0, x0] = k; pts = []
        while q:
            y, x = q.popleft(); pts.append((y, x))
            for y2, x2 in ((y+1,x),(y-1,x),(y,x+1),(y,x-1)):
                if 0 <= y2 < H and 0 <= x2 < W and mask[y2, x2] and not lab[y2, x2]:
                    lab[y2, x2] = k; q.append((y2, x2))
        out.append(np.array(pts))
    return out


def gblur(x, r):
    return np.asarray(Image.fromarray(x.astype(np.float32), 'F').resize(x.shape[::-1]).filter(ImageFilter.BoxBlur(r))) if False else \
        _box(x, r)


def _box(x, r):
    out = x.astype(np.float64)
    for ax in (0, 1):
        for _ in range(3):
            p = np.pad(out, [(r + 1, r) if i == ax else (0, 0) for i in range(2)], mode='edge')
            cs = np.cumsum(p, axis=ax)
            hi = np.take(cs, range(2 * r + 1, cs.shape[ax]), axis=ax)
            lo = np.take(cs, range(0, cs.shape[ax] - 2 * r - 1), axis=ax)
            out = (hi - lo) / (2 * r + 1)
    return out.astype(np.float32)


def whiten_head(im, R=46, debug=False):
    a = np.asarray(im.convert('RGBA')).astype(np.float32)
    rgb, al = a[..., :3], a[..., 3] / 255
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    lum = rgb.mean(2)
    H, W = lum.shape
    red = (r > g + 22) & (r > b + 12) & (r > 70)
    red[170:] = False                                       # legs
    beakzone = np.asarray(Image.fromarray((red * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(11))) > 0
    bird = al > 0.85
    # eyes: compact very dark blobs in the upper bird, not part of the beak
    eyes = []
    for pts in blobs((lum < 55) & bird & ~beakzone):
        h = np.ptp(pts[:, 0]) + 1; w = np.ptp(pts[:, 1]) + 1
        py, px = pts[:, 0].mean(), pts[:, 1].mean()
        if 4 <= len(pts) <= 160 and max(h, w) <= 2.5 * min(h, w) + 2 and py < 150:
            eyes.append((len(pts), py, px, pts))
    if not eyes:
        return (im, im.convert('RGB')) if debug else im
    eyes.sort(key=lambda e: -e[0]); eyes = eyes[:2]
    # side view: both blobs on the same side of the beak -> the one nearer
    # the beak is the eye, the other is the dark ear patch (paint it out)
    ry, rx = np.nonzero(red)
    if len(eyes) == 2 and len(rx) >= 6:
        bx = rx.mean()
        if (eyes[0][2] - bx) * (eyes[1][2] - bx) > 0 and abs(eyes[0][2] - eyes[1][2]) > 12:
            eyes = [min(eyes, key=lambda e: abs(e[2] - bx))]
    keep = np.zeros(lum.shape, bool)
    for _, _, _, pts in eyes: keep[pts[:, 0], pts[:, 1]] = True
    keep = np.asarray(Image.fromarray((keep * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(3))) > 0
    yy, xx = np.mgrid[0:H, 0:W]
    head = np.zeros(lum.shape, bool)
    for _, py, px, _ in eyes:
        head |= ((yy - py) ** 2 + (xx - px) ** 2) < R * R
    head &= yy < max(e[1] for e in eyes) + 22               # not down the neck
    # local white: the bright head feathers around each pixel
    L = np.where(bird, lum, 0).astype(np.uint8)
    white = np.asarray(Image.fromarray(L).filter(ImageFilter.MaxFilter(17)).filter(ImageFilter.GaussianBlur(3))).astype(np.float32)
    spot = head & bird & ~beakzone & ~keep & ((white - lum) > 26)
    spot = np.asarray(Image.fromarray((spot * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(3))) > 0
    spot &= head & ~beakzone & ~keep & (al > 0.3)
    sm = np.clip(_box(spot.astype(np.float32), 1) * 1.5, 0, 1) * ~keep
    # fill from clean head feathers, spreading inward
    clean = (head | (np.hypot(yy - eyes[0][1], xx - eyes[0][2]) < R + 12)) & bird & ~spot & ~beakzone & ~keep
    fill = rgb.copy(); known = clean.astype(np.float32)
    for rad in (3, 6, 10, 16, 24):
        den = _box(known, rad)
        est = np.dstack([_box(fill[..., i] * known, rad) for i in range(3)]) / (den[..., None] + 1e-4)
        newk = (den > 0.03) & (known == 0)
        fill[newk] = est[newk]; known = np.maximum(known, newk.astype(np.float32))
    out = rgb * (1 - sm[..., None]) + fill * sm[..., None]
    res = Image.fromarray(np.dstack([out, a[..., 3]]).clip(0, 255).astype(np.uint8))
    if debug:
        dbg = np.asarray(im.convert('RGB')).copy(); dbg[spot] = (255, 0, 0); dbg[keep] = (0, 255, 0)
        return res, Image.fromarray(dbg)
    return res

