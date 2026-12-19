#!/usr/bin/python3
"""Masks for the landing's seasonal fireworks (code/src/app/landing/fireworks),
which play only in the LEFT window of the NIGHT scene, over the bay:

  night/fireworks-mask.png          the open left pane: the window-glass mask
                                    (glass/mask-night.png) left of the frame
                                    (x < 516), plus a fading strip of the
                                    middle window's sky above the monitor
                                    (x 570-720) for stars that carry over
                                    past the frame. Fireworks show IN FRONT of
                                    the distant hills (closer than the ridge).
  night/fireworks-curtain-mask.png  the window seen THROUGH the sheer curtain
                                    (the rain/storm overcast mask minus the
                                    glass mask, above the radio): the canvas
                                    copy drawn there is softened and dimmed.
  night/fireworks-water-mask.png    the BAY's water (dark blue, right of the
                                    lit shoreline), where the reflections go.

Rerun if the night scene image or the glass masks change.
Usage: /usr/bin/python3 artifacts/make-fireworks-masks.py
"""
import os
from PIL import Image, ImageDraw, ImageFilter
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUB = os.path.join(ROOT, 'code', 'public')
FRAME_X = 516            # the left window's frame starts here (scene px)
CARRY_FULL, CARRY_END = 640, 720   # middle-window carry-over: full to 640, gone by 720
SILL_Y = 330             # below this the curtain hangs in front of the room, not the window


def alpha(path):
    return np.asarray(Image.open(os.path.join(PUB, path)).getchannel('A')).astype(np.int32)


def save(a, name):
    out = np.zeros(a.shape + (4,), np.uint8)
    out[..., :3] = 255
    out[..., 3] = np.clip(a, 0, 255).astype(np.uint8)
    p = os.path.join(PUB, 'night', name)
    Image.fromarray(out).save(p, optimize=True)
    ys, xs = np.nonzero(a > 128)
    print(f'{name:32} x {xs.min()}-{xs.max()}  y {ys.min()}-{ys.max()}  {os.path.getsize(p) // 1024} KB')


glass = alpha('glass/mask-night.png')
wet = alpha('glass/wet-night.png')

# 1. the open pane, plus the CARRY-OVER: the near strip of the middle window
# (the sky above the monitor, right of the frame), where the edge of a shell
# that bursts by the frame shows past it. Full strength next to the frame,
# faded out to nothing by CARRY_END so there is never a visible cut-off.
pane = glass.copy()
pane[:, FRAME_X:] = 0
xs = np.arange(glass.shape[1])
carry = glass * np.clip((CARRY_END - xs) / float(CARRY_END - CARRY_FULL), 0, 1)[None, :]
carry[:, :FRAME_X] = 0
save(pane + carry.astype(np.int32), 'fireworks-mask.png')

# 2. behind the sheer curtain
cur = np.clip(wet - glass, 0, 255)
cur[:, FRAME_X:] = 0
cur[SILL_Y:, :] = 0
cur = (cur > 0).astype(np.uint8) * 255
cur = np.asarray(Image.fromarray(cur).filter(ImageFilter.GaussianBlur(2))).astype(np.int32)
save(cur, 'fireworks-curtain-mask.png')

# 3. the bay's water: ALL of it, from the far water line down to the beach
# palms and from the shore right up to the window frame. The first version
# kept only the dark middle of the bay (eroded 9 px, blurred 7, faded over
# the top 40 rows), so the far water, the strip along the frame, the corner
# by the palms and the shallows inside the surf line showed no reflections.
rgb = np.asarray(Image.open(os.path.join(PUB, 'desk-scene-night.webp')).convert('RGB')).astype(np.int32)
r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
lum = rgb.mean(2)
H, W = lum.shape
yy, xx = np.mgrid[0:H, 0:W]
# blue-ish and not a lamp; the frame side is left OPEN here (x up to FRAME_X
# + 12 counts as water) so the feathering below doesn't dim the water next
# to the frame: the pane mask cuts it off hard there, as the frame does
water = (b > r + 4) & (lum < 150) & (lum > 14)
water |= (xx >= FRAME_X - 2) & (xx < FRAME_X + 12)
water &= (yy > 213) & (yy < SILL_Y) & (xx > 380) & (xx < FRAME_X + 12)
water &= ~((yy < 232) & (xx < 440))       # a dark speck in the town above the beach
water &= ~((yy > 316) & (xx < 430))       # the sill line by the radio
m = Image.fromarray((water * 255).astype(np.uint8))
# close the surf lines, boats and lamp reflections (they sit ON the water),
# then keep only the piece connected to the open bay
m = m.filter(ImageFilter.MedianFilter(5)).filter(ImageFilter.MaxFilter(7)).filter(ImageFilter.MinFilter(7))
ImageDraw.floodfill(m, (480, 270), 128)
m = Image.fromarray(((np.asarray(m) == 128) * 255).astype(np.uint8))
# a SOFT but narrow feather toward the shore (a crisp edge showed as a box)
m = np.asarray(m.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(3))).astype(np.float32)
fade = np.clip((yy - 214) / 9.0, 0, 1)    # the far water line: a thin sliver, eased in
save((m * fade * pane / 255.0).astype(np.int32), 'fireworks-water-mask.png')
