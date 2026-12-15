#!/usr/bin/env python3
"""Place the NIGHT scene's stars in the clear sky and write them out as TS data.

Stars are a live DOM layer (twinkling via CSS) in the landing component, but
WHERE they go is decided here, once, from the night image itself: a star may
only sit on clear, dark-blue sky —
  - inside one of the window SKY regions (above the hills / sea horizon /
    monitor, clear of the window frames),
  - dark and blue-dominant (not curtain, palms, frame, city lights),
  - smooth (low local texture), and NOT cloud: the night clouds are barely
    brighter than clear sky and the same blue, so they're found by texture
    at cloud scale instead (detrended luminance energy over ~17px),
  - and away from the moon's glow,
with the whole 7x7 neighbourhood passing (so none sit on a silhouette edge).
Candidates are scattered with a fixed seed and a minimum spacing. Brightness
falls off toward the horizon: stars higher in the sky are slightly brighter
(and a touch bigger) than those near it.

Run from the repo root:
  python3 artifacts/make-night-stars.py            # writes TS + a mask preview
Writes code/src/app/landing/night-stars/night-stars.data.ts
(and a debug preview to /tmp/night-stars-preview.png).
"""
from PIL import Image, ImageFilter, ImageDraw
import numpy as np

SRC = 'code/public/desk-scene-night.webp'
OUT = 'code/src/app/landing/night-stars/night-stars.data.ts'
PREVIEW = '/tmp/night-stars-preview.png'

# Window sky regions, scene-% (x0, x1, y0, y1).
REGIONS = [
    (18.0, 30.4, 0.4, 13.0),   # left window, above the hills
    (34.4, 64.4, 0.4, 11.6),   # above the monitor
    (65.4, 82.3, 0.4, 18.2),   # palms window, above the sea horizon
    (85.8, 99.6, 0.4, 18.2),   # far right, moon side
]
MOON = (94.2, 13.0)       # scene-% center of the moon
MOON_CLEAR = 10.0         # no stars within this many scene-% (x units) of it
HORIZON_Y = 18.5          # scene-%: brightness falls toward this line
CLOUD_E = 2.2             # cloud-scale texture energy above which it's cloud
COUNT = 26                # target number of stars (sparse = realistic)
MIN_SPACING = 38          # scene px between stars
SEED = 20261224


def main():
    im = Image.open(SRC).convert('RGB')
    W, H = im.size
    a = np.asarray(im).astype(np.float32)
    R, G, B = a[..., 0], a[..., 1], a[..., 2]
    lum = a.mean(axis=2)

    # Local texture (std over ~7px): clouds and silhouette edges are textured.
    L = Image.fromarray(lum.astype('uint8'))
    m1 = np.asarray(L.filter(ImageFilter.BoxBlur(3))).astype(np.float32)
    m2 = np.asarray(Image.fromarray(np.clip(lum * lum / 255, 0, 255).astype('uint8'))
                    .filter(ImageFilter.BoxBlur(3))).astype(np.float32) * 255
    std = np.sqrt(np.maximum(m2 - m1 * m1, 0))

    # Cloud-scale texture: luminance minus its large-scale gradient, then the
    # local RMS over ~17px. Clear sky is a smooth gradient (low); cloud puffs
    # and their gaps are lumpy (high).
    def bb(x, r):
        k = 2 * r + 1
        c = np.pad(np.pad(x, r, mode='edge').cumsum(0).cumsum(1), ((1, 0), (1, 0)))
        return (c[k:, k:] - c[:-k, k:] - c[k:, :-k] + c[:-k, :-k]) / (k * k)
    hp = lum - bb(lum, 30)
    cloud_e = np.sqrt(bb(hp * hp, 8))

    ok = (cloud_e < CLOUD_E) & (B > R + 10) & (B >= G) & (lum > 12) & (lum < 70) & (std < 5.5)

    reg = np.zeros_like(ok)
    for x0, x1, y0, y1 in REGIONS:
        reg[int(y0 / 100 * H):int(y1 / 100 * H), int(x0 / 100 * W):int(x1 / 100 * W)] = True
    ok &= reg

    yy, xx = np.mgrid[0:H, 0:W]
    mx, my = MOON[0] / 100 * W, MOON[1] / 100 * H
    ok &= np.hypot(xx - mx, (yy - my) * 1.0) > MOON_CLEAR / 100 * W

    # Whole 7x7 neighbourhood must pass (min filter on the mask).
    okm = np.asarray(Image.fromarray((ok * 255).astype('uint8')).filter(ImageFilter.MinFilter(9))) > 0

    # Cloud guard: within each region, skip pixels clearly brighter than that
    # region's clear-sky level (thin cloud the texture test can miss).
    for x0, x1, y0, y1 in REGIONS:
        sl = (slice(int(y0 / 100 * H), int(y1 / 100 * H)), slice(int(x0 / 100 * W), int(x1 / 100 * W)))
        vals = lum[sl][okm[sl]]
        if vals.size:
            lim = np.percentile(vals, 70) + 6
            sub = okm[sl]
            sub &= lum[sl] < lim
            okm[sl] = sub

    rng = np.random.default_rng(SEED)
    cand = np.argwhere(okm)
    rng.shuffle(cand)
    stars = []
    for y, x in cand:
        if len(stars) >= COUNT:
            break
        if any((x - sx) ** 2 + (y - sy) ** 2 < (MIN_SPACING * rng.uniform(0.7, 1.4)) ** 2 for sx, sy, *_ in stars):
            continue
        h = 1 - min(y / (HORIZON_Y / 100 * H), 1)        # 1 at top, 0 at horizon
        # Realistic magnitude spread: most stars are barely-there pinpricks,
        # only a few stand out. Scaled by height (higher = brighter).
        mag = rng.random() ** 2.2                          # skewed toward faint
        standout = len(stars) % 7 == 3                     # ~1 in 7 noticeable
        base = 0.85 if standout else 0.22 + 0.4 * mag
        b = base * (0.55 + 0.45 * h ** 0.8)
        r = (0.75 if standout else 0.45 + 0.2 * mag) * (0.85 + 0.15 * h)
        tint = int(rng.integers(0, 3))                     # 0 white, 1 warm, 2 blue
        stars.append((int(x), int(y), round(float(np.clip(b, 0.12, 1.0)), 2), round(float(r), 2), tint))

    # TS data: [x%, y%, brightness 0..1, size (scene px)], plus twinkle timing.
    lines = []
    for x, y, b, r, tint in stars:
        dur = round(float(rng.uniform(4.0, 9.0)), 2)
        delay = round(float(-rng.uniform(0, 9.0)), 2)
        lines.append(f'  [{x / W * 100:.2f}, {y / H * 100:.2f}, {b}, {r}, {dur}, {delay}, {tint}],')
    ts = ('// GENERATED by artifacts/make-night-stars.py — do not edit by hand.\n'
          '// [x %, y %, brightness 0..1, size (scene px), twinkle s, delay s, tint 0 white/1 warm/2 blue]\n'
          'export const NIGHT_STARS: readonly (readonly number[])[] = [\n'
          + '\n'.join(lines) + '\n];\n')
    import os
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    open(OUT, 'w').write(ts)

    pv = im.copy()
    ov = Image.fromarray((okm * 255).astype('uint8'))
    pv.paste((0, 120, 0), mask=ov.point(lambda v: 90 if v else 0))
    d = ImageDraw.Draw(pv)
    for x, y, b, r, _t in stars:
        s = 2 + r * 2
        d.ellipse([x - s, y - s, x + s, y + s], outline=(255, 255, int(255 * b)))
    pv.save(PREVIEW)
    print(f'{len(stars)} stars -> {OUT}; preview -> {PREVIEW}')


if __name__ == '__main__':
    main()
