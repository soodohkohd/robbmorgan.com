#!/usr/bin/python3
"""The still surf painted out of the served scenes: code/public/desk-scene-<time>.webp.

Robb (Dec 21 2026): the pictures have their own, still breakers along the left-hand shore. The animated surf covers
them once it is playing, but for a moment at a scene swap (and at first load) the still ones showed, then jumped. Like
the clouds, they are taken out of the copies in code/ (the originals in artifacts/ are never edited).

What the shore looks like with no wave on it is taken from the surf animation itself (artifacts/waves/beach-wave-<time>.webp,
the same band of the picture with the wave moving through it): for every pixel of the band, the frames are ranked by
brightness and the one an eighth of the way up is kept. Foam is the brightest thing that ever passes a pixel, so what
is left is the water, the wet sand and the dry sand as they are between waves. That calm band is laid into the scene
through the band's own soft alpha (the palms along the shore are cut out of it, so they are untouched).
Works on the served copies: RERUN after make-scene-clouds.py --cloudless (which rebuilds them from the originals).
usage: make-calm-shore.py [--preview FILE] [morning|afternoon|evening|night ...]
"""
import os, sys
import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUB = os.path.join(ROOT, 'code', 'public')
# the .beach-wave box in the scene (landing.scss): left 21.8%, top 24.5%, width 9.8%, height 10.8% of 1670 x 941
X0, Y0, BW, BH = 364, 230, 164, 102

def calm(t):
    im = Image.open(os.path.join(ROOT, 'artifacts', 'waves', f'beach-wave-{t}.webp'))
    fr = []
    for i in range(0, im.n_frames, 2):
        im.seek(i); fr.append(np.asarray(im.convert('RGBA')).astype(np.float32))
    fr = np.stack(fr)                                             # frames, h, w, 4
    lum = fr[..., :3] @ np.array([0.3, 0.59, 0.11], np.float32)
    lum = np.where(fr[..., 3] > 200, lum, 1e9)                    # only frames in which the pixel is really there
    order = np.argsort(lum, axis=0)
    n_ok = (fr[..., 3] > 200).sum(0)
    pick = np.take_along_axis(order, np.clip((n_ok * 0.12).astype(int), 0, len(fr) - 1)[None], 0)[0]
    yy, xx = np.mgrid[0:fr.shape[1], 0:fr.shape[2]]
    rgb = fr[pick, yy, xx, :3]
    # (only where the band is there in most frames, at its weakest: the wave's own dissolving edge left a ragged outline)
    alpha = np.percentile(fr[..., 3], 10, axis=0) * (n_ok > len(fr) * 0.6)
    out = np.dstack([rgb, alpha]).clip(0, 255).astype(np.uint8)
    return Image.fromarray(out, 'RGBA').resize((BW, BH), Image.LANCZOS)

def main():
    prev = sys.argv[sys.argv.index('--preview') + 1] if '--preview' in sys.argv else None
    rows = []
    times = ('morning', 'afternoon', 'evening', 'night')
    # (only the scenes named, if any are: each run re-encodes the served copy, so do not redo the ones that have not been rebuilt)
    for t in [a for a in sys.argv[1:] if a in times] or times:
        p = os.path.join(PUB, f'desk-scene-{t}.webp')
        scene = Image.open(p).convert('RGB')
        before = scene.crop((X0 - 30, Y0 - 20, X0 + BW + 30, Y0 + BH + 20))
        c = calm(t)
        scene.paste(c, (X0, Y0), c)
        after = scene.crop((X0 - 30, Y0 - 20, X0 + BW + 30, Y0 + BH + 20))
        if prev:
            row = Image.new('RGB', (before.width * 2 + 4, before.height)); row.paste(before, (0, 0)); row.paste(after, (before.width + 4, 0)); rows.append(row)
        else:
            scene.save(p, 'webp', quality=85, method=6)
        print(t, 'ok')
    if prev:
        sh = Image.new('RGB', (rows[0].width, sum(r.height for r in rows)))
        y = 0
        for r in rows: sh.paste(r, (0, y)); y += r.height
        sh.resize((sh.width * 2, sh.height * 2), Image.LANCZOS).save(prev)

if __name__ == '__main__':
    main()
