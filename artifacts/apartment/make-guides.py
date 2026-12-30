#!/usr/bin/env python3
"""make-guides.py <out dir>: what the image model is given for the OFFICE views (make-rooms.py first).
<view>-layout.png: the 3D render, with the desk scene's own sea carried on in the window beside the desk.
edge-<side>.png: the strip of the desk photo that the view has to run on from (the framed portrait left out)."""
import sys
from PIL import Image
import os
H = os.path.dirname(os.path.abspath(__file__)); P = H + '/../../code/public/'; out = sys.argv[1]; LEVEL = 365 - 193
for t in ('morning', 'afternoon', 'evening', 'night'):
    ph = Image.open(f'{P}desk-palms-{t}.webp').convert('RGB')
    ph.crop((0, 0, 190, 941)).resize((380, 1882)).save(f'{out}/edge-s-{t}.png'); ph.crop((1080, 0, 1670, 941)).resize((1180, 1882)).save(f'{out}/edge-n-{t}.png')
def sea(t):
    """Outside, beyond the photo's right edge: its right window once more, mirrored (so it runs on without a step)."""
    d = Image.open(f'{P}desk-scene-{t}.webp').convert('RGB').crop((1432, 0, 1670, 941)); m = d.transpose(Image.FLIP_LEFT_RIGHT)
    s = Image.new('RGB', (476, 1113)); s.paste(m.resize((238, 1113)), (0, 0)); s.paste(d.resize((238, 1113)), (238, 0)); s.paste(m.crop((0, 0, 238, 2)).resize((238, LEVEL)), (0, 0)); s.paste(d.crop((0, 0, 238, 2)).resize((238, LEVEL)), (238, 0))
    s.paste(m, (0, LEVEL)); s.paste(d, (238, LEVEL)); return s
if __name__ == '__main__':
    for v in ('office-s', 'office-n', 'office-e'):
        im = Image.open(f'{H}/renders/raw-{v}-afternoon.png'); bg = Image.new('RGB', im.size, (225, 215, 195))
        if v == 'office-n': bg.paste(sea('afternoon'), (0, 0))
        bg.paste(im, (0, 0), im); bg.resize((1536, 1024), Image.LANCZOS).save(f'{out}/{v}-layout.png')
