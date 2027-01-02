#!/usr/bin/python3
"""Frond masks for the landing's .palm-frond-cover layers (one per time of day),
written to artifacts/working/sky-plane/fronds-<time>.png.

The sky plane flies ABOVE the swaying .palm-breeze-* crowns (their crown masks
are rough outlines that include sky, so flying under them hid the jet in open
sky). To put it back behind the leaves, each crown is painted a second time on
top of the plane: .palm-frond-cover, same box, same sway animation, masked by
the crown mask INTERSECTED with this PNG. So the cover shows real fronds only,
rocking in lock-step with the palms, and the plane shows in every sky gap.

The PNG is full-scene size (1670x941): alpha 255 on fronds / 0 on sky inside
the flight band (y 0..BAND_H, x in PALM_X), and 255 everywhere below the band
(the cover there just duplicates the breeze layer, so the palm-lights bulbs that
live in the covers keep their full glow). Alpha is SOFT, by each pixel's color
distance from its row's sky: solid fronds opaque, the photo's blurry halo around
them partly see-through, sky clear. No growth (the cover sways with the fronds,
so no slack is needed).

Usage: /usr/bin/python3 artifacts/make-palm-frond-covers.py [--preview DIR]
Rerun if a desk-scene image changes.
"""
import os, sys
from PIL import Image, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'artifacts', 'working', 'sky-plane')
W, H = 1670, 941
BAND_H = 246                 # the sky-plane flight band is y < 140, but the fronds are keyed all the way down the crowns (to just above the horizon): the covers are also what gives the palms their green back in a mid-day storm (styles.scss), and an opaque block there coloured the sky too
PALM_X = (1020, 1480)        # palm crowns live in this span
MULLION_X = (1383, 1431)     # = .mullion-patch: covers stay CLEAR here (full height)

LO, HI = 0.30, 0.75          # alpha ramp, as fractions of the sky->darkest-frond distance

def row_refs(px, y):
    """Sky + darkest-frond color for one row of the palm span (sky = median of
    the brightest quarter, frond = 5th percentile by brightness)."""
    row = sorted((px[x, y] for x in range(*PALM_X) if not MULLION_X[0] <= x < MULLION_X[1]), key=sum)
    top = row[len(row) * 3 // 4:]
    sky = tuple(sorted(c[i] for c in top)[len(top) // 2] for i in range(3))
    return sky, row[len(row) // 20]

def dist(a, b):
    return sum((a[i] - b[i]) ** 2 for i in range(3)) ** 0.5

def main():
    os.makedirs(OUT, exist_ok=True)
    prev = sys.argv[sys.argv.index('--preview') + 1] if '--preview' in sys.argv else None
    for t in ('morning', 'afternoon', 'evening', 'night'):
        im = Image.open(os.path.join(ROOT, 'code', 'public', f'desk-scene-{t}.webp')).convert('RGB')
        px = im.load()
        # SOFT alpha: how far each pixel's color is from this row's sky,
        # ramped between LO and HI of the sky->frond distance. Solid fronds
        # are opaque, the blurry blue-green halo around them is partly see-
        # through (the plane fades behind it instead of vanishing in sky),
        # and anything sky-colored is clear.
        band = Image.new('L', (W, BAND_H), 0); o = band.load()
        for y in range(BAND_H):
            sky, dark = row_refs(px, y)
            D = dist(sky, dark); lo, hi = LO * D, HI * D
            sky_l = sum(sky)
            for x in range(*PALM_X):
                c = px[x, y]
                if sum(c) >= sky_l:          # brighter than sky = cloud, never frond
                    continue
                a = (dist(c, sky) - lo) / (hi - lo)
                o[x, y] = int(255 * min(1, max(0, a)))
        band = band.filter(ImageFilter.GaussianBlur(0.6))
        alpha = Image.new('L', (W, H), 255)
        alpha.paste(band, (0, 0))
        # The static .mullion-patch sits under the covers; keep them off it so
        # palm3a/3b's sway can't drag the (dark, "frond"-colored) frame along.
        alpha.paste(0, (MULLION_X[0], 0, MULLION_X[1], H))
        mask = Image.new('RGBA', (W, H), (255, 255, 255, 0)); mask.putalpha(alpha)
        path = os.path.join(OUT, f'fronds-{t}.png')
        mask.save(path, optimize=True)
        print(t, os.path.getsize(path), 'bytes')
        if prev:
            crop = im.crop((PALM_X[0], 0, PALM_X[1], BAND_H)).convert('RGBA')
            red = Image.new('RGBA', crop.size, (255, 0, 0, 0))
            red.putalpha(band.crop((PALM_X[0], 0, PALM_X[1], BAND_H)).point(lambda v: v * 6 // 10))
            Image.alpha_composite(crop, red).resize((crop.width * 2, crop.height * 2)).save(
                os.path.join(prev, f'fronds-{t}.png'))

if __name__ == '__main__':
    main()
