#!/usr/bin/env python3
"""code/public/sky/cut-<name>.png: the sky masks (artifacts/working/sky/mask-<name>.png, greyscale, what the other scripts make and edit) with the mask in their ALPHA.
sky-sprites.ts cuts the clouds with these: an iPhone does not apply a greyscale mask (`mask-mode: luminance`) to a WebGL canvas, and the
mid-day cloud bank lay over the curtain, the post and the monitor (Robb). Run after anything that writes a mask-*.png."""
import glob, os
from PIL import Image
A = os.path.dirname(os.path.abspath(__file__)); W = A + '/working/sky/'; P = A + '/../code/public/sky/'
for f in glob.glob(W + 'mask-*.png'):
    m = Image.open(f).convert('L'); Image.merge('LA', (Image.new('L', m.size, 255), m)).save(P + os.path.basename(f).replace('mask-', 'cut-'), optimize=True); print(os.path.basename(f))
