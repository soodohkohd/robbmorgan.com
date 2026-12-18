#!/usr/bin/python3
"""July 4th desk flag (tag `july-4-flag`): the US desk flag from the photo
Robb supplied (artifacts/flag/desk-flag-source.png), cut out of its white
background, standing in the succulent pot on the landing desk.

  code/public/flag/flag.png              the flag + stick, 3x scene px
  code/public/flag/leaves-<time>.png     the succulent's leaves around the
                                         stick's base, cut from each scene,
                                         drawn ON TOP so the stick goes in
                                         behind them

A classic desk flag: a thin black pole with a gold spear finial, the flag
hanging LIMP from the top of the pole and falling diagonally down to the
LEFT in soft folds (over the curtain, clear of the radio), so we see its
reverse: canton at the top, next to the pole.
Placement (scene px) lives in code/src/app/landing/desk-flag/desk-flag.ts.
Usage: /usr/bin/python3 artifacts/make-desk-flag.py
"""
import os, math
from PIL import Image, ImageDraw, ImageFilter
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUB = os.path.join(ROOT, 'code', 'public')
OUT = os.path.join(PUB, 'flag')
S = 3                                   # render scale (scene px * S)
FW, FH = 64, 34                         # flag size in scene px (1.9:1)
STICK = 132                             # pole length in scene px
RED, WHITE, BLUE = (178, 34, 52), (240, 238, 232), (40, 52, 104)


def flat_flag(w, h):
    im = Image.new('RGB', (w, h), WHITE)
    d = ImageDraw.Draw(im)
    sh = h / 13
    for i in range(0, 13, 2):
        d.rectangle([0, round(i * sh), w, round((i + 1) * sh) - 1], fill=RED)
    cw, ch = w * 0.4, sh * 7
    d.rectangle([0, 0, round(cw), round(ch) - 1], fill=BLUE)
    r = h * 0.0616 / 2                  # star outer radius (official spec)
    for row in range(9):
        cols = 6 if row % 2 == 0 else 5
        for c in range(cols):
            x = cw / 12 * (2 * c + 1 + (row % 2))
            y = ch / 10 * (row + 1)
            pts = []
            for k in range(10):
                a = -math.pi / 2 + k * math.pi / 5
                rr = r if k % 2 == 0 else r * 0.382
                pts.append((x + rr * math.cos(a), y + rr * math.sin(a)))
            d.polygon(pts, fill=WHITE)
    return im


def waved(flag):
    """Indoor droop: ripples growing toward the fly end, plus a little sag;
    shading from the ripple slope; fabric grain."""
    a = np.asarray(flag).astype(np.float32)
    h, w, _ = a.shape
    out = np.zeros((h + 40 * S, w, 4), np.float32)
    rng = np.random.default_rng(3)
    grain = rng.normal(0, 1, (h, w)).astype(np.float32)
    grain = np.asarray(Image.fromarray(((grain * 18) + 128).clip(0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.8))).astype(np.float32) - 128
    lam = w / 2.3
    for x in range(w):
        u = x / (w - 1)                 # 0 at the stick, 1 at the fly end
        amp = (0.6 + 2.8 * u) * S
        ph = 2 * math.pi * x / lam
        dy = amp * math.sin(ph) + (4.5 * S) * u ** 1.6      # ripple + droop
        slope = math.cos(ph) * (0.25 + 0.75 * u)
        shade = 1.0 + 0.22 * slope                           # lit from the upper left (the window)
        squash = 1 - 0.06 * u * (0.5 + 0.5 * math.sin(ph + 1.2))
        for y in range(h):
            ty = int(round(10 * S + dy + y * squash))
            if 0 <= ty < out.shape[0]:
                c = a[y, x] * shade + grain[y, x] * 0.35
                out[ty, x, :3] = c
                out[ty, x, 3] = 255
    return soften(out, 0.7 * S / 2, fill=True)


def soften(rgba, r, fill=False):
    """Blur premultiplied, so transparent (black) pixels don't leave a dark
    fringe. fill: first close 1-px row gaps left by the ripple squash."""
    a = rgba[..., 3:4] / 255
    rgb = rgba[..., :3] * a
    def blur(x, rr):
        ch = [np.asarray(Image.fromarray(x[..., i].clip(0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(rr))).astype(np.float32) for i in range(x.shape[2])]
        return np.stack(ch, -1)
    if fill:
        rgb = np.maximum(rgb, blur(rgb, 0.8) * 0)  # (kept simple: gaps are closed by the alpha blur below)
        ga = blur(a * 255, 0.9) / 255
        gc = blur(rgb, 0.9)
        hole = (a < 0.5) & (ga > 0.35)
        rgb = np.where(hole, gc / np.maximum(ga, 1e-3), rgb)
        a = np.where(hole, 1.0, a)
        rgb = rgb * a
    rgb_b = blur(rgb, r); a_b = blur(a * 255, r) / 255
    col = rgb_b / np.maximum(a_b, 1e-3)
    return Image.fromarray(np.dstack([col, a_b * 255]).clip(0, 255).astype(np.uint8))


def draped(flag, px, top, theta0=60, theta1=66, fold_lambda=None):
    """A desk flag hanging LIMP from the top of its pole: the hoist runs down
    the pole, and the cloth falls away diagonally (steeper toward the
    bottom edge), gathered into soft folds that run along its length.
    Forward-mapped from a 2x source, holes closed, shaded by the folds."""
    a = np.asarray(flag).astype(np.float32)
    h, w, _ = a.shape                       # w = length (from the hoist), h = hoist height
    W, H = int(px + 4 * S), int(top + w + h + 10 * S)
    acc = np.zeros((H, W, 3), np.float32); cnt = np.zeros((H, W), np.float32)
    lam = fold_lambda or h / 2.2
    rng = np.random.default_rng(5)
    grain = rng.normal(0, 1, (h, w)).astype(np.float32)
    for t in range(h):
        v = t / (h - 1)
        th = math.radians(theta0 + (theta1 - theta0) * v)
        dx, dy = -math.cos(th), math.sin(th)          # hangs down and to the LEFT
        nx, ny = -dy, dx                              # across the cloth
        for s_ in range(w):
            u = s_ / (w - 1)
            ph = 2 * math.pi * (t / lam + 0.35 * u)   # folds run along the length, drifting
            fold = math.sin(ph)
            amp = (0.3 + 1.5 * u) * S
            gather = 1 - 0.18 * (0.5 + 0.5 * math.cos(ph)) * min(1, u * 3)   # folds take up width
            x = px - 0.5 * S + s_ * dx * 0.98 + (t * gather - t) * nx + fold * amp * nx
            y = top + t * gather + s_ * dy * 0.98 + fold * amp * ny
            shade = 1.0 + 0.30 * math.cos(ph) * min(1, u * 2.5) - 0.12 * u
            c = a[t, s_] * shade + grain[t, s_] * 4
            xi, yi = int(round(x)), int(round(y))
            if 0 <= xi < W and 0 <= yi < H:
                acc[yi, xi] += c; cnt[yi, xi] += 1
    col = acc / np.maximum(cnt, 1)[..., None]
    alpha = (cnt > 0).astype(np.float32) * 255
    return soften(np.dstack([col, alpha]), 0.6 * S / 2, fill=True), (W, H)


SRC = os.path.join(ROOT, 'artifacts', 'flag', 'desk-flag-source.png')   # the photo Robb supplied
POLE_X, TOP_Y, FOOT_Y = 254, 52, 632      # in the photo: pole centre, finial tip, bottom edge
SCENE_H = 175                             # finial tip to the pole's foot in the pot (scene px)


def main():
    """Cut the supplied desk-flag photo out of its white background: the
    background is the pure-white region connected to the image border (the
    flag's white stripes are ~243, so they stay), feathered, then scaled to
    3x scene size."""
    os.makedirs(OUT, exist_ok=True)
    im = Image.open(SRC).convert('RGB')
    a = np.asarray(im).astype(np.int32)
    near = (a.min(2) >= 249).astype(np.uint8) * 255
    m = Image.fromarray(near).copy()
    for p in ((0, 0), (m.width - 1, 0), (0, m.height - 1), (m.width - 1, m.height - 1)):
        if m.getpixel(p) == 255:
            ImageDraw.floodfill(m, p, 128)
    bg = (np.asarray(m) == 128)
    alpha = np.asarray(Image.fromarray(((~bg) * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(5)).filter(ImageFilter.GaussianBlur(0.9))).astype(np.float32)   # trim the white rim
    # un-mix the white background from the soft edge pixels
    al = np.maximum(alpha / 255, 0.2)[..., None]
    rgb = np.where(alpha[..., None] < 250, (a - 255 * (1 - al)) / al, a)
    out = np.dstack([rgb.clip(0, 255), alpha]).astype(np.uint8)
    cut = Image.fromarray(out).crop((POLE_X - 130, TOP_Y - 4, POLE_X + 90, FOOT_Y))
    k = SCENE_H * S / (FOOT_Y - TOP_Y)
    cut = cut.resize((round(cut.width * k), round(cut.height * k)), Image.LANCZOS)
    cut.save(os.path.join(OUT, 'flag.png'), optimize=True)
    print('flag.png', cut.size, f'pole at x {130 * k / S:.1f}, tip at y {4 * k / S:.1f} scene px in the image, scale {k / S:.3f}')


LEAF_BOX = (96, 446, 150, 500)           # around the stick's base (scene px)


def leaves():
    """The succulent's leaves around the stick's base, cut from each scene:
    the mask is found once (green, in the afternoon scene) and applied to all
    four, since the camera never moves."""
    x0, y0, x1, y1 = LEAF_BOX
    day = np.asarray(Image.open(os.path.join(PUB, 'desk-scene-afternoon.webp')).convert('RGB')).astype(np.int32)[y0:y1, x0:x1]
    r, g, b = day[..., 0], day[..., 1], day[..., 2]
    lum = day.mean(2); sat = day.max(2) - day.min(2)
    m = ((lum < 150) | (sat > 70)).astype(np.uint8) * 255       # not the pale curtain behind
    m = Image.fromarray(m).filter(ImageFilter.MedianFilter(3)).filter(ImageFilter.GaussianBlur(0.6))
    for t in ('morning', 'afternoon', 'evening', 'night'):
        sc = Image.open(os.path.join(PUB, f'desk-scene-{t}.webp')).convert('RGB').crop(LEAF_BOX)
        sc.putalpha(m)
        sc.save(os.path.join(OUT, f'leaves-{t}.png'), optimize=True)
    print('leaves-<time>.png', LEAF_BOX)


if __name__ == '__main__':
    main()
    leaves()
