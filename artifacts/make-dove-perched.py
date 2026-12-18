#!/usr/bin/python3
"""Perched sprites for the landing's window visitor: a WHITE DOVE (a white
domestic pigeon) standing on green screen, chroma-keyed. Pixabay #116725
(free licence, no attribution):
https://pixabay.com/videos/white-pigeon-pigeon-dove-bird-116725/
Source: artifacts/seagull/video/pixabay-116725-white-dove-greenscreen.mp4.

ONE continuous sprite, perched.webp: the real clip from 1.8 s to 15.3 s
(13.5 s: profile, looking up and around, turning, back to profile). At 15.3 s
the dove is back in its 1.8 s pose to within a few px, so the loop needs no
cut: the last second just eases that small offset to zero. (Separate pose
sprites, swapped and mirrored, made the head jump between positions.)

Scale: the head is ~33 scene px wide, between the flying dove's head at the
desk edge (~50, looked too big) and a gull-sized match (~21, too small).
Only the head, neck and upper chest fit the 360x320 canvas (the rest is
always below the desk): head top at canvas (263, 40). The page shows the
canvas at 240x213 scene px.

Usage: /usr/bin/python3 artifacts/make-dove-perched.py
"""
import os, subprocess, tempfile
from PIL import Image, ImageFilter
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
VID = os.path.join(ROOT, 'artifacts', 'seagull', 'video', 'pixabay-116725-white-dove-greenscreen.mp4')
OUT = os.environ.get('SEAGULL_OUT', os.path.join(ROOT, 'code', 'public', 'seagull'))
FF = '/opt/homebrew/bin/ffmpeg'
CW, CH = 360, 320                     # sprite canvas (the page's .perch box)
HEAD = (970, 80)                      # source px: head top in the profile pose
FEET_Y = 940                          # source px: where the toes rest
S = 0.42                              # canvas px per source px (head ~33 scene px wide)
OX, OY = 263 - HEAD[0] * S, 40 - HEAD[1] * S


def key(path, shift=(0.0, 0.0)):
    a = np.asarray(Image.open(path).convert('RGB')).astype(np.float32)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    gd = g - np.maximum(r, b)
    alpha = np.clip(1 - (gd - 10) / 45, 0, 1)
    alpha[FEET_Y + 12:] = 0                             # floor + reflection
    a[..., 1] = np.minimum(g, (r + b) / 2 + 3)          # despill
    lum = a.mean(2, keepdims=True)                      # neutral feather edges
    edge = np.clip((0.97 - alpha) / 0.5, 0, 1)[..., None]
    a = a * (1 - edge * 0.85) + lum * edge * 0.85
    al = Image.fromarray((alpha * 255).astype(np.uint8)).filter(ImageFilter.MedianFilter(3)).filter(ImageFilter.GaussianBlur(0.7))
    im = Image.fromarray(np.dstack([a, np.asarray(al)]).clip(0, 255).astype(np.uint8))
    im = im.resize((round(1920 * S), round(1080 * S)), Image.LANCZOS)
    can = Image.new('RGBA', (CW, CH), (0, 0, 0, 0))
    can.paste(im, (round(OX + shift[0] * S), round(OY + shift[1] * S)))
    return can


def head_pos(path):
    """Head top (source px): the topmost keyed pixels' x, and their y."""
    a = np.asarray(Image.open(path).convert('RGB')).astype(np.int16)
    m = (a[..., 1] - np.maximum(a[..., 0], a[..., 2])) < 25
    m[FEET_Y:] = False
    ys, xs = np.nonzero(m)
    top = ys.min()
    return float(xs[ys < top + 30].mean()), float(top)


def loop(t0, t1, fps, ease_s=1.0):
    d = tempfile.mkdtemp()
    subprocess.run([FF, '-loglevel', 'error', '-y', '-ss', str(t0), '-t', str(t1 - t0), '-i', VID,
                    '-vf', f'fps={fps}', os.path.join(d, '%04d.png')], check=True)
    fs = [os.path.join(d, f) for f in sorted(os.listdir(d))]
    # the last frame vs the first: ease that offset in over the last second
    (x0, y0), (x1, y1) = head_pos(fs[0]), head_pos(fs[-1])
    n = len(fs); k = max(1, round(ease_s * fps))
    out = []
    for i, f in enumerate(fs):
        t = max(0.0, (i - (n - 1 - k)) / k)            # 0 ... 1 over the last k frames
        t = t * t * (3 - 2 * t)
        out.append(key(f, ((x0 - x1) * t, (y0 - y1) * t)))
    print(f'loop {t0}-{t1} s: end offset {x1 - x0:+.0f},{y1 - y0:+.0f} source px eased out')
    return out[:-1]                                     # last == first: drop it


def save(fr, name, ms, loop=0):
    p = os.path.join(OUT, name)
    fr[0].save(p, 'webp', save_all=True, append_images=fr[1:], duration=ms, loop=loop, quality=76, method=6)
    print(f'{name:12} {len(fr):3} frames  {os.path.getsize(p) // 1024} KB')


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    save(loop(1.8, 15.3, 8), 'perched.webp', 125)
