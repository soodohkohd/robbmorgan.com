#!/usr/bin/python3
"""Masks for the landing's seasonal fireworks (code/src/app/landing/fireworks),
which play only in the LEFT window of the NIGHT scene, over the bay:

  night/fireworks-mask.png          the open left pane: the window-glass mask
                                    (glass/mask-night.png) left of the frame
                                    (x < 516). Fireworks show IN FRONT of the
                                    distant hills (closer than the ridge).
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
from PIL import Image, ImageFilter
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUB = os.path.join(ROOT, 'code', 'public')
FRAME_X = 516            # the left window's frame starts here (scene px)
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

# 1. the open pane
pane = glass.copy()
pane[:, FRAME_X:] = 0
save(pane, 'fireworks-mask.png')

# 2. behind the sheer curtain
cur = np.clip(wet - glass, 0, 255)
cur[:, FRAME_X:] = 0
cur[SILL_Y:, :] = 0
cur = (cur > 0).astype(np.uint8) * 255
cur = np.asarray(Image.fromarray(cur).filter(ImageFilter.GaussianBlur(2))).astype(np.int32)
save(cur, 'fireworks-curtain-mask.png')

# 3. the bay's water: dark and blue, in the open pane right of the shore
rgb = np.asarray(Image.open(os.path.join(PUB, 'desk-scene-night.webp')).convert('RGB')).astype(np.int32)
r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
lum = rgb.mean(2)
water = (b > r + 6) & (lum < 95) & (pane > 128)
yy, xx = np.mgrid[0:rgb.shape[0], 0:rgb.shape[1]]
water &= (yy > 212) & (yy < SILL_Y) & (xx > 380)
water &= ~((yy < 232) & (xx < 440))       # a dark speck in the town above the beach
water &= ~((yy > 316) & (xx < 430))       # the sill line by the radio
m = Image.fromarray((water * 255).astype(np.uint8))
m = m.filter(ImageFilter.MedianFilter(5)).filter(ImageFilter.MaxFilter(3)).filter(ImageFilter.MinFilter(3))
# feather it WIDE: the reflection must fade out softly toward the shore and
# the far water line (a crisp edge showed as a box when the bay lit up), and
# weaken toward the far (top) edge where the water is a thin sliver
m = np.asarray(m.filter(ImageFilter.MinFilter(9)).filter(ImageFilter.GaussianBlur(7))).astype(np.float32)
fade = np.clip((yy - 214) / 40.0, 0, 1)
save((m * fade).astype(np.int32), 'fireworks-water-mask.png')
