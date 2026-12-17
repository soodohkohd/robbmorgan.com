#!/usr/bin/python3
"""Sky masks for the landing sky plane: where the plane may show through the
palm crowns. One per time of day, written to code/public/sky-plane/.

The plane flies ABOVE the swaying palm-breeze layers, so it needs its own
occlusion: this mask is opaque (alpha 255) on open sky and clear (0) on palm
fronds, inside the high flight band only (scene y 0..BAND_H). Outside the palm
area it's fully opaque; the window frames / monitor / curtain are handled by
the component's clip-path + gradient, not here.

Fronds are detected per scene by color (green/dark vs. sky + clouds), then
GROWN by GROW px so the crowns' +/-2 deg sway can't swing a frond out from
under a plane that should be hidden: small sky gaps stay closed, big ones open.

Usage: /usr/bin/python3 artifacts/make-sky-plane-masks.py [--preview DIR]
"""
import os, sys
from PIL import Image, ImageFilter, ImageChops

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'code', 'public', 'sky-plane')
W, H = 1670, 941
BAND_H = 140                 # must match the component (14.88% of 941)
PALM_X = (1020, 1480)        # palm crowns live in this span
GROW = 5                     # px of dilation around fronds
MULLION_X = (1384, 1430)     # right window mullion: cut by the component's clip, not here

def is_frond(t, r, g, b):
    lum = 0.299 * r + 0.587 * g + 0.114 * b
    if t == 'night':
        return lum < 14
    if t == 'evening':
        return lum < 95
    # day scenes: sky/clouds are bright and blue-leaning; fronds are dark or green
    return lum < 110 or (g > b + 6 and lum < 190)

def main():
    os.makedirs(OUT, exist_ok=True)
    prev = sys.argv[sys.argv.index('--preview') + 1] if '--preview' in sys.argv else None
    for t in ('morning', 'afternoon', 'evening', 'night'):
        im = Image.open(os.path.join(ROOT, 'code', 'public', f'desk-scene-{t}.webp')).convert('RGB')
        px = im.load()
        occ = Image.new('L', (W, BAND_H), 0); o = occ.load()
        for y in range(BAND_H):
            for x in range(*PALM_X):
                if is_frond(t, *px[x, y]):
                    o[x, y] = 255
        # Leave the mullion out: the component clips it exactly, and treating
        # it as a frond would grow a gap on both sides of it.
        for y in range(BAND_H):
            for x in range(*MULLION_X):
                o[x, y] = 0
        occ = occ.filter(ImageFilter.MaxFilter(2 * GROW + 1))
        # soften the edge a touch so the plane slides behind fronds, not pops
        occ = occ.filter(ImageFilter.GaussianBlur(1))
        alpha = ImageChops.invert(occ)
        mask = Image.new('RGBA', (W, BAND_H), (255, 255, 255, 0)); mask.putalpha(alpha)
        mask.save(os.path.join(OUT, f'mask-{t}.png'), optimize=True)
        print(t, os.path.getsize(os.path.join(OUT, f'mask-{t}.png')), 'bytes')
        if prev:
            band = im.crop((900, 0, 1670, BAND_H)).convert('RGBA')
            red = Image.new('RGBA', band.size, (255, 0, 0, 0))
            red.putalpha(occ.crop((900, 0, 1670, BAND_H)).point(lambda v: v // 2))
            Image.alpha_composite(band, red).save(os.path.join(prev, f'skymask-{t}.png'))

if __name__ == '__main__':
    main()
