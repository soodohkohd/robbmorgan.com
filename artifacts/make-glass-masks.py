#!/usr/bin/python3
"""Window-glass masks for the landing's weather layer (<app-weather>):
code/public/glass/mask-<time>.png, full scene size, alpha = glass.

Left pane: full strength right up to the curtain's edge (traced by hand; it
matches all four scenes within ~5 px), and a faint 32% behind the sheer
fabric, since the view through it is wet / foggy too. The left pane stops just above the radio
handle (it sits slightly differently per scene); the strip right of the radio
runs down to the desk. The other panes are fixed shapes (they're the same in
every scene): above the monitor, right of it (the mullion leans), and the
right window, minus the books and mug.

Usage: /usr/bin/python3 artifacts/make-glass-masks.py [--preview DIR]
"""
import os, sys
from PIL import Image, ImageDraw, ImageFilter
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'code', 'public', 'glass')
W, H = 1670, 941
LEFT_BOTTOM = 372        # left pane runs down to the radio (body + handle cut out)
# Radio, in front of the glass (same in all four scenes, traced on a 4x grid):
RADIO_TOP = [(150, 372), (213, 352), (300, 350), (400, 349), (440, 348), (480, 350), (495, 355), (503, 368), (520, 368), (520, 941), (150, 941)]
HANDLE = [(203, 364), (205, 351), (213, 343), (221, 339), (231, 337), (240, 332), (280, 330), (330, 329), (380, 329), (420, 330), (431, 332), (442, 336), (448, 343), (452, 352), (454, 362), (438, 362), (436, 353), (432, 348), (426, 346), (420, 346), (380, 346), (330, 346), (280, 347), (245, 348), (237, 351), (230, 355), (226, 364)]
FRAME_X = 521            # left pane's right edge (the frame starts at x 522)

# Curtain edge, traced by hand on a 2x grid (scene px). It's within ~5 px
# in all four scenes, so one trace serves them all.
CURTAIN = [(0, 310), (40, 302), (80, 295), (120, 288), (160, 279), (200, 268),
           (240, 257), (280, 246), (320, 234), (340, 228)]
SHEER = 0.32             # rain seen through the sheer fabric
WET_SHEER = 0.8          # rain / storm overcast: evenly over the WHOLE curtain (the view behind the fabric greys)
FOG_SHEER = 0.15         # (the view THROUGH the fabric is fogged by curtain-fog-<time>.webp instead)

def curtain_edge():
    ys, xs = zip(*CURTAIN)
    return np.interp(np.arange(H), ys, xs)

# The radio, in front of the glass: identical in all four scenes, traced by
# hand on an 8x grid of the afternoon scene (scene px). Glass between the
# handle bar and the body is NOT cut.
BAR_TOP = [(230, 340), (250, 336), (270, 334), (280, 333), (300, 331), (330, 330), (360, 329), (400, 329), (430, 331)]
BAR_BOT = [(430, 341), (400, 340), (360, 340), (330, 340), (300, 342), (280, 345), (260, 348), (250, 349), (230, 352)]
# the radio's top edge is a straight, gently sloping line (measured at 5x):
# y = 358.5 at x 220 rising to ~349 at x 460, then the rounded corner.
BODY_TOP = [(200, 359.3)] + [(x, 358.5 - (x - 220) * 0.04) for x in range(220, 461, 10)] + \
           [(470, 350.5), (478, 353.5), (486, 357.5), (493, 362), (499, 368), (503, 378), (505, 390),
            (506, 410), (507, 440), (508, 470), (509, 500)]
LEFT_POST = [(204, 369), (203, 356), (207, 349), (214, 344), (224, 340), (233, 338), (239, 342), (237, 349),
             (227, 351), (221, 355), (219, 369)]
RIGHT_POST = [(423, 329), (432, 330), (443, 335), (450, 343), (453, 351), (461, 351), (463, 359), (439, 359),
              (439, 351), (435, 343), (427, 341)]

def radio_cut():
    m = Image.new('L', (W, H), 0)
    d = ImageDraw.Draw(m)
    d.polygon(BAR_TOP + BAR_BOT, fill=255)
    d.polygon(BODY_TOP + [(509, H), (156, H), (156, 396), (158, 386), (162, 377), (168, 370), (176, 365), (188, 361.5)], fill=255)   # rounded left corner (traced at 5x)
    d.polygon(LEFT_POST, fill=255)
    d.polygon(RIGHT_POST, fill=255)
    return np.asarray(m.filter(ImageFilter.GaussianBlur(0.5))).astype(np.float32) / 255

# the succulent in front of the lower curtain (traced on a 2x grid)
PLANT = [(0, 449), (12, 441), (28, 443), (40, 431), (55, 433), (66, 439), (80, 431), (96, 439),
         (104, 449), (118, 451), (132, 459), (141, 470), (136, 479), (147, 488), (151, 495), (0, 495)]

def lower_curtain():
    """The curtain's lower part, left of the radio down to the desk (scene px
    x 0-158, y 330-492), minus the succulent in front of it."""
    m = Image.new('L', (W, H), 0)
    d = ImageDraw.Draw(m)
    d.rectangle((0, 330, 158, 492), fill=255)
    d.polygon(PLANT, fill=0)
    out = np.asarray(m.filter(ImageFilter.GaussianBlur(1))).astype(np.float32) / 255
    out *= np.clip((np.arange(W) - 4) / 16, 0, 1)[None, :]        # fade into the wall on the left
    return out

def main():
    global RADIO_CUT, LOWER_CURTAIN
    RADIO_CUT = radio_cut()
    LOWER_CURTAIN = lower_curtain()
    os.makedirs(OUT, exist_ok=True)
    prev = sys.argv[sys.argv.index('--preview') + 1] if '--preview' in sys.argv else None
    # drawn at 4x and scaled down: anti-aliased edges (a 1x polygon along the
    # LEANING mullion stair-steps, and the fog shows every step)
    SS = 4
    fixed = Image.new('L', (W * SS, H * SS), 0)
    d = ImageDraw.Draw(fixed)
    S = lambda pts: [(x * SS, y * SS) for x, y in pts]
    # right of the radio: its right side widens toward the desk (measured)
    d.polygon(S([(500, 362), (FRAME_X, 362), (FRAME_X, 500), (509, 500), (508, 470), (507, 440), (506, 410), (505, 390), (503, 378)]), fill=255)
    d.rectangle((570 * SS, 0, 1090 * SS, 130 * SS), fill=255)                               # above the monitor
    d.polygon(S([(1078, 0), (1386, 0), (1384.5, 100), (1380.5, 300), (1377.5, 400), (1376, 507), (1078, 507)]), fill=255)    # right of the monitor
    # ...then the monitor's real outline cut back out (measured from the
    # scene): top edge y 125, rounded top-right corner, right edge x ~1084.
    # (A plain box stopped at y 121 / x 1082: a strip of dry glass showed.)
    d.polygon(S([(560, 125), (1071, 125), (1075, 125.6), (1078.5, 126.8), (1081, 128.6), (1082.8, 131), (1083.9, 134), (1084.5, 137.5),
                 (1084.6, 180), (1084.2, 300), (1083.8, 400), (1083.5, 520), (560, 520)]), fill=0)
    d.polygon(S([(1427, 0), (1670, 0), (1670, 507), (1417.5, 507)]), fill=255)
    d.polygon(S([(1202, 438), (1468, 462), (1468, 520), (1133, 520), (1133, 470)]), fill=0)   # books
    d.ellipse((1498 * SS, 475 * SS, 1638 * SS, 505 * SS), fill=0); d.rectangle((1498 * SS, 490 * SS, 1638 * SS, 520 * SS), fill=0)  # mug
    fixed = fixed.resize((W, H), Image.LANCZOS)
    for t, sheer, name in [(t, sh, nm) for t in ('morning', 'afternoon', 'evening', 'night')
                           for sh, nm in ((0, 'mask'), (FOG_SHEER, 'fog'), (WET_SHEER, 'wet'))]:
        e = curtain_edge()
        left = np.zeros((H, W), np.float32)
        xs = np.arange(W)
        for y in range(LEFT_BOTTOM + 8):
            # full strength on the glass right up to the fabric's edge; behind
            # the sheer curtain, a faint SHEER of it (fading out to the left)
            # full strength from ~12 px under the fabric's edge (the curtain
            # hangs a few px differently per scene; the sheer edge hides the overlap)
            if name == 'fog':
                ramp = np.clip((xs - (e[y] - 22)) / 10, 0, 1)
                ramp = np.maximum(ramp, sheer * np.clip((xs - 120) / 60, 0, 1))
            else:
                # drops ('mask') stop EXACTLY at the fabric's edge (no drops on
                # the curtain); the overcast ('wet') also covers the curtain evenly
                ramp = np.clip((xs - (e[y] + 1)) / 3, 0, 1)
                ramp = np.maximum(ramp, sheer * np.clip((xs - 4) / 16, 0, 1))
            # the frame leans: its inner edge runs from x 512 at the top to 521 by y 400
            ramp = ramp * np.clip(min(FRAME_X, 512 + 9 * y / 400) + 0.5 - xs, 0, 1)   # anti-aliased
            left[y] = ramp
        cut = RADIO_CUT
        left *= 1 - cut
        if name == 'wet':
            left = np.maximum(left, sheer * LOWER_CURTAIN)
        m = np.maximum(np.asarray(fixed).astype(np.float32) / 255, left)
        out = Image.new('RGBA', (W, H), (255, 255, 255, 0))
        out.putalpha(Image.fromarray((m * 255).astype(np.uint8)))
        p = os.path.join(OUT, f'{name}-{t}.png')
        out.save(p, optimize=True)
        print(t, os.path.getsize(p), 'bytes; curtain edge at y 0/100/200/300:', [int(e[y]) for y in (0, 100, 200, 300)])
        if prev:
            sc = Image.open(os.path.join(ROOT, 'code', 'public', f'desk-scene-{t}.webp')).convert('RGB').crop((150, 0, 540, 360))
            red = Image.new('RGB', sc.size, (255, 0, 0))
            sc = Image.composite(red, sc, Image.fromarray((m[0:360, 150:540] * 110).astype(np.uint8)))
            sc.save(os.path.join(prev, f'glass-{t}.png'))

if __name__ == '__main__':
    main()
