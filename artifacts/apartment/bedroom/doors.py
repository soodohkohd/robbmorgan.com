"""The bath's and closet's doors in bed-e, WIDER (Robb: "seem thin - not the normal width"; they were 22 in). Out into the bare wall on both sides, to the
proportions of the apartment's other doors; the bed, nightstands and lamps are not touched. Only the panels stretch (their grain runs across): casing,
stiles and lever keep their size. Px of the 1536 x 1024 view, after every hour is in the afternoon's shape."""
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd
TOP, FOOT = 172.5, 848.5
#        new x -> old x: wall, casing, (lever's end) panel's start, panel's end, casing, wall
DOORS = [((113, 121, 201, 339, 390, 397), (113, 152, 232, 333, 384, 397)), ((1139, 1145, 1218, 1346, 1415, 1424), (1139, 1151, 1224, 1317, 1386, 1424))]
BED = [[(420, 780), (400, 805), (390, 818.5), (384, 825), (365, 844), (347, 865), (347, 900), (420, 900)], [(1115, 780), (1135, 804), (1145, 814.5), (1153.5, 822), (1179, 843), (1195, 865), (1195, 900), (1115, 900)]]
def widen(a):
    a = a.astype(float); one = a.ndim == 2; a = a[..., None] if one else a; yy, xx = np.mgrid[0:1024, 0:1536].astype(float); out = a.copy(); k = 4
    im = Image.new('L', (1536 * k, 1024 * k)); d = ImageDraw.Draw(im); [d.polygon([(x * k, y * k) for x, y in p], fill=255) for p in BED]; bed = np.asarray(im.resize((1536, 1024), Image.BOX)) / 255.
    for new, old in DOORS:
        x0, x1 = new[0], new[-1]; sx = np.interp(np.arange(x0, x1) + .0, new, old); y = yy[:, x0:x1]
        w = np.dstack([nd.map_coordinates(a[..., c], (y, np.broadcast_to(sx, y.shape)), order=3, mode='nearest') for c in range(a.shape[2])])
        m = np.clip((y - TOP) / 2 + .5, 0, 1) * np.clip((FOOT - y) / 2 + .5, 0, 1) * (1 - bed[:, x0:x1]); out[:, x0:x1] = w * m[..., None] + a[:, x0:x1] * (1 - m[..., None])
    return out[..., 0] if one else out
