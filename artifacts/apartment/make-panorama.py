#!/usr/bin/env python3
"""THE WORLD OUTSIDE, whole: the desk scene's own view with the room taken away, for the windows that see more of it.
Desk-scene coordinates (1670 x 941, horizon row 193, 835 px = 45 degrees): x 280..1520, y -150..677, at 1536 x 1024.
   make-panorama.py guide <out dir>   what is known (the desk's glass), the rest flat grey for the image model to paint
   make-panorama.py lay               views/pan-<t>.png + the known parts put back -> renders/pan-<t>.png"""
import os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
H = os.path.dirname(os.path.abspath(__file__)); P = H + '/../../code/public/'
X0, Y0, K = 280, -150, 1536 / 1240
TIMES = ('morning', 'afternoon', 'evening', 'night')
# the desk's open glass, well inside its edges (scene px)
GLASS = [[(322, 0), (516, 0), (516, 332), (440, 300), (322, 262), (306, 200)], [(580, 0), (1080, 0), (1080, 112), (580, 112)],
         [(1092, 0), (1380, 0), (1371, 438), (1140, 428), (1092, 440)], [(1436, 0), (1520, 0), (1520, 452), (1426, 452)]]
def known(t):
    a = Image.open(f'{P}desk-scene-{t}.webp').convert('RGB'); b = Image.open(f'{P}sky/base-{t}.png').convert('RGB').resize((1670, 200)); 
    full = Image.new('RGB', (1670, 1100), (128, 128, 128)); m = Image.new('L', (1670, 1100), 0); d = ImageDraw.Draw(m)
    full.paste(a, (0, 150))
    for g in GLASS: d.polygon([(x, y + 150) for x, y in g], fill=255)
    # sky above the photo and over the whole width: the page's own empty sky
    sky = np.asarray(b).astype(float); top = np.repeat(sky[2:5].mean(0)[None], 150, 0); step = (sky[3] - sky[43]) / 40 * .5
    top = np.clip(top + step[None] * np.arange(150, 0, -1)[:, None, None], 0, 255)
    full.paste(Image.fromarray(top.astype('uint8')), (0, 0)); full.paste(Image.fromarray(sky[:150].astype('uint8')).crop((560, 0, 1670, 150)), (560, 150))
    d.rectangle((0, 0, 1670, 150), fill=255); d.rectangle((560, 0, 1670, 296), fill=255)
    return full.crop((X0, 0, 1520, 827)), m.crop((X0, 0, 1520, 827))
if __name__ == '__main__':
    if sys.argv[1] == 'guide':
        for t in TIMES:
            f, m = known(t); g = Image.new('RGB', f.size, (128, 128, 128)); g.paste(f, (0, 0), m); g.resize((1536, 1024), Image.LANCZOS).save(f'{sys.argv[2]}/pan-{t}-known.png')
    else:
        for t in TIMES:
            src = f'{H}/views/pan-{t}.png'
            if not os.path.exists(src): continue
            f, m = known(t); m = m.filter(ImageFilter.MinFilter(9)).filter(ImageFilter.GaussianBlur(5)); p = Image.open(src).convert('RGB').resize(f.size, Image.LANCZOS)
            a, b, w = np.asarray(p).astype(float), np.asarray(f).astype(float), np.asarray(m).astype(float)[..., None] / 255
            # the painted parts take the known parts' tone, spread smoothly from where both exist
            def low(z, s=40): return np.asarray(Image.fromarray(z.clip(0, 255).astype('uint8')).filter(ImageFilter.GaussianBlur(s))).astype(float)
            ww = np.stack([np.asarray(Image.fromarray((w[..., 0] * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(40))).astype(float) / 255] * 3, -1)
            gain = (low(b * w) + 8 * (1 - ww) + 1) / (low(a * w) + 8 * (1 - ww) + 1); a = a * (1 + (gain.clip(.6, 1.6) - 1) * np.clip(ww * 3, 0, 1))
            Image.fromarray((a * (1 - w) + b * w).clip(0, 255).astype('uint8')).save(f'{H}/renders/pan-{t}.png')
