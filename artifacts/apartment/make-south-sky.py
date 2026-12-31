#!/usr/bin/env python3
"""rooms/music-s-sky.png: where the SKY is in the music room's window (alpha), so that the live clouds (sky-sprites, view 'south') pass
behind the ridge and the trees. A soft matte: how far each pixel's colour is from the clear sky of its own row. Needs scipy.
  make-south-sky.py [picture]      default music/hill-bare-afternoon.png (the two moving trees are drawn over the clouds)"""
import os, sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd
H = os.path.dirname(os.path.abspath(__file__)); P = H + '/../../code/public/rooms/'
a = np.asarray(Image.open(sys.argv[1] if len(sys.argv) > 1 else H + '/music/hill-bare-afternoon.png').convert('RGB').resize((1536, 1024))).astype(float); g = np.asarray(Image.open(P + 'music-s-mask.png').getchannel('A')) / 255.
y0, y1 = 100, 284; yy = np.arange(y0, y1); sky = np.stack([np.median(a[y, 880:930], 0) if y < 255 else np.median(a[y, 1040:1060], 0) for y in yy]); sky = nd.gaussian_filter1d(sky, 5, axis=0)
d = np.abs(a[y0:y1] - sky[:, None]).max(2); al = np.clip(1 - (d - 11) / 26, 0, 1); al[al < .06] = 0
# only what hangs together with the top of the window: nothing pale further down the hill
lab, n = nd.label((al > .35) & (g[y0:y1] > .5)); keep = np.unique(lab[8:14, 470:1070]); keep = keep[keep > 0]; near = nd.binary_dilation(np.isin(lab, keep), iterations=3)
m = np.zeros((1024, 1536)); m[y0:y1] = al * near; m[:y0 + 1] = 1; m[y1 - 8:y1] *= np.linspace(1, 0, 8)[:, None]; m *= g
o = np.full((1024, 1536, 4), 255, 'uint8'); o[..., 3] = (m * 255).round(); Image.fromarray(o).save(P + 'music-s-sky.png')
