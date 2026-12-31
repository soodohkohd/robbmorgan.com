"""ONE APARTMENT, ONE LIGHT: the office is the measure (Robb: its hours are right, the other rooms' were not). Every other view is turned to the
colour, and most of the way to the brightness, that the OFFICE's plaster has at that hour where no sun or lamp falls. Bright things move less than
the wall (a lamp, white paper stay what they are). finish.py calls it for the living and the music room, make-outside.py for the balcony."""
import numpy as np
OFFICE = {'morning': (163, 141, 118), 'afternoon': (138, 117, 94), 'evening': (112, 69, 36), 'night': (91, 63, 38)}      # the plaster's shade, the office's two walls together
WALL = {'living-n': [(520, 330, 560, 560), (870, 200, 1040, 300)], 'living-e': [(1262, 255, 1310, 400), (945, 300, 990, 640), (20, 200, 170, 520)], 'living-s': [(508, 560, 780, 820), (510, 130, 780, 220)], 'living-w': [(130, 150, 200, 500), (1385, 150, 1460, 500)],
        'bed-n': [(700, 80, 1450, 440)], 'bed-e': [(400, 60, 560, 300), (980, 60, 1130, 300)], 'bed-s': [(700, 60, 860, 420), (1190, 60, 1330, 700)], 'bed-w': [(320, 850, 1280, 1000)],
        'kitchen-n': [(620, 440, 735, 600), (1160, 100, 1330, 500)], 'kitchen-e': [(700, 82, 920, 125), (900, 215, 1200, 290)], 'kitchen-s': [(330, 110, 490, 400), (990, 110, 1160, 400)], 'kitchen-w': [(20, 185, 330, 285), (1350, 260, 1520, 420)],
        'balcony-n': [(600, 200, 800, 640)], 'balcony-s': [(520, 60, 700, 480)], 'balcony-e': [(75, 240, 115, 640), (290, 330, 440, 420), (1275, 420, 1370, 700)],
        'music-n': [(800, 640, 930, 760), (1290, 250, 1400, 560)], 'music-e': [(40, 120, 420, 340), (1100, 120, 1220, 500)], 'music-w': [(250, 660, 1300, 700), (1340, 120, 1470, 640)], 'music-s': [(1160, 150, 1380, 900)]}
def shade(a, v):
    z = np.concatenate([a[y0:y1, x0:x1].reshape(-1, 3) for x0, y0, x1, y1 in WALL[v]]); L = z @ [.3, .59, .11]; return np.median(z[L <= np.median(L)], 0)
def gain(a, v, t, bright=.65):
    w, o = shade(a, v), np.array(OFFICE[t], float); lum = lambda c: c @ [.3, .59, .11]; k = (lum(o) / lum(w)); hue = (o / lum(o)) / (w / lum(w)); return hue.clip(.72, 1.38) * np.clip(k ** bright, .75, 1.35)
def lay(a, g, wall=None):
    """wall: how bright the shaded plaster is in this picture. What is well brighter (a patch of sun) keeps most of its own colour: cooled with the
    wall it turned white, where the office's is golden."""
    lum = np.array([.3, .59, .11]); m = a[..., :3].max(2, keepdims=True) / 255; f = 1 - .75 * np.clip((m - .72) / .28, 0, 1) ** 1.5; k = g @ lum; hue = g / k
    if wall is not None: sun = np.clip(((a[..., :3] @ lum)[..., None] / wall - 1.12) / .6, 0, 1); hue = hue ** (1 - .8 * sun)
    a[..., :3] *= 1 + (hue * k - 1) * f; return a
def match(a, v, t):
    g = gain(a, v, t); print('   tone', v, t, g.round(2), flush=True); return lay(a, g, shade(a, v) @ [.3, .59, .11])
