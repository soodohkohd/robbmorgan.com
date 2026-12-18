#!/usr/bin/python3
"""Perched seagull sprites for the landing's <app-seagull>, all from REAL video
(Pixabay, free license, see artifacts/seagull/SOURCES.md):

The FLYING bird is a white dove: see make-dove-flight.py.

PERCHED, from pixabay-118020-greenscreen.mp4 (a gull standing on green
screen, chroma-keyed). All poses share the camera, so the bird's feet stay
put: each sprite is the same crop, feet at the bottom-center.
  preen.webp       head down preening (busy, not watching you)
  cam.webp         head up, looking straight at you
  turn-r.webp      one-shot: turns from you to its right-hand profile
  side-r.webp      alert profile, beak right (subtle live movement)
  (the page mirrors these for the left side)

Usage: /usr/bin/python3 artifacts/make-seagull-video.py
"""
import os, subprocess, tempfile
from PIL import Image, ImageFilter
import numpy as np
import sys as _sys
_sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'seagull'))
from whitehead import whiten_head   # paints out the dark winter head spots, keeps the eyes

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'artifacts', 'seagull', 'video')
OUT = os.environ.get('SEAGULL_OUT', os.path.join(ROOT, 'code', 'public', 'seagull'))
FF = '/opt/homebrew/bin/ffmpeg'

def save(frames, name, ms, loop=0, q=80):
    p = os.path.join(OUT, name)
    frames[0].save(p, 'webp', save_all=True, append_images=frames[1:], duration=ms, loop=loop,
                   quality=q, method=6)
    print(f'{name:16} {len(frames):3} frames {frames[0].size} {os.path.getsize(p) // 1024} KB')

def greenscreen(t0, t1, fps=12):
    d = tempfile.mkdtemp()
    subprocess.run([FF, '-loglevel', 'error', '-y', '-ss', str(t0), '-t', str(t1 - t0),
                    '-i', os.path.join(SRC, 'pixabay-118020-greenscreen.mp4'),
                    '-vf', f'fps={fps},crop=720:640:600:110', os.path.join(d, '%04d.png')], check=True)
    out = []
    for f in sorted(os.listdir(d)):
        a = np.asarray(Image.open(os.path.join(d, f)).convert('RGB')).astype(np.float32)
        r, g, b = a[..., 0], a[..., 1], a[..., 2]
        gd = g - np.maximum(r, b)
        alpha = np.clip(1 - (gd - 25) / 55, 0, 1)
        a[..., 1] = np.minimum(g, np.maximum(r, b) + 6)          # despill
        al = Image.fromarray((alpha * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.7))
        im = Image.fromarray(np.dstack([a, np.asarray(al)]).clip(0, 255).astype(np.uint8))
        out.append(whiten_head(im.resize((360, 320), Image.LANCZOS)))
    return out

def perched():
    save(greenscreen(0.0, 4.0, 10), 'preen.webp', 100)
    cam = greenscreen(6.4, 6.9, 12)
    save(cam + cam[-2:0:-1], 'cam.webp', 110)
    save(greenscreen(13.15, 13.65, 16), 'turn-r.webp', 62, loop=1)
    side = greenscreen(13.7, 15.5, 10)
    save(side + side[-2:0:-1], 'side-r.webp', 100)

if __name__ == '__main__':
    import sys
    os.makedirs(OUT, exist_ok=True)
    perched()
