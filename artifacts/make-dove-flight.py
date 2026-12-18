#!/usr/bin/python3
"""Flying sprites for the landing's <app-seagull> visitor: a WHITE DOVE, cut
from a 4K green-screen clip (Pixabay #366120, free licence, no attribution:
https://pixabay.com/videos/white-dove-dove-bird-flight-flying-366120/).
Source: artifacts/seagull/video/pixabay-366120-dove-greenscreen.mp4.

The dove faces the camera, hovering in slow motion; the clip loops, and its
frames 297-448 are one complete wingbeat that stays inside the frame (in the
other beats the raised wings leave the top of the picture).

  hover-slow.webp   the beat, unhurried: the approach from up and away
  hover.webp        faster: from about halfway to the window
  hover-flare.webp  fastest: braking just before it drops onto the sill
  takeoff.webp      fast beats for the departure (flap away, hover, climb)

The perched bird is unchanged (the gull, make-seagull-video.py perched()).
Option 2 (a black-and-white gull flight) is saved in
artifacts/seagull/option2-bw-gull/.

Usage: /usr/bin/python3 artifacts/make-dove-flight.py
"""
import os, subprocess, tempfile
from PIL import Image, ImageFilter
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
VID = os.path.join(ROOT, 'artifacts', 'seagull', 'video', 'pixabay-366120-dove-greenscreen.mp4')
OUT = os.environ.get('SEAGULL_OUT', os.path.join(ROOT, 'code', 'public', 'seagull'))
FF = '/opt/homebrew/bin/ffmpeg'
BEAT = (297, 448)          # one full wingbeat, wings raised -> down -> raised
FS = 500                   # sprite canvas (the page shows it at 680 scene px)
SPAN = 270                 # median wingspan in the canvas (the old gull's ~255)


def key(path):
    """Green-screen key -> RGBA. 1920x1080 input."""
    a = np.asarray(Image.open(path).convert('RGB')).astype(np.float32)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    gd = g - np.maximum(r, b)                                   # greenness
    alpha = np.clip(1 - (gd - 12) / 48, 0, 1)
    a[..., 1] = np.minimum(g, (r + b) / 2 + 2)                  # despill
    # edges: what's left of the spill tints them cyan; a white bird's
    # feather edges are neutral -> pull them to their own brightness
    lum = a.mean(2, keepdims=True)
    edge = np.clip((0.97 - alpha) / 0.5, 0, 1)[..., None]
    a = a * (1 - edge * 0.85) + lum * edge * 0.85
    al = Image.fromarray((alpha * 255).astype(np.uint8)).filter(ImageFilter.MedianFilter(3)).filter(ImageFilter.GaussianBlur(0.6))
    return np.dstack([a, np.asarray(al)]).clip(0, 255).astype(np.uint8)


def frames():
    d = tempfile.mkdtemp()
    a0, a1 = BEAT
    subprocess.run([FF, '-loglevel', 'error', '-y', '-i', VID,
                    '-vf', f"select='between(n\\,{a0 - 1}\\,{a1 - 1})',scale=1920:1080:flags=lanczos",
                    '-vsync', '0', os.path.join(d, '%04d.png')], check=True)
    fs = [key(os.path.join(d, f)) for f in sorted(os.listdir(d))]
    # one fixed crop for the whole beat (the bird's own bob stays in):
    # centered on the body, scaled so the median wingspan is SPAN px
    spans, cxs, cys = [], [], []
    for f in fs:
        ys, xs = np.nonzero(f[..., 3] > 128)
        spans.append(xs.max() - xs.min())
        body = f[..., 3][:, 900:1020] > 128                     # the body column
        by, _ = np.nonzero(body)
        cxs.append((xs.max() + xs.min()) / 2); cys.append(by.mean())
    s = SPAN / float(np.median(spans))
    cx, cy = float(np.median(cxs)), float(np.median(cys))
    out = []
    for f in fs:
        im = Image.fromarray(f).resize((round(1920 * s), round(1080 * s)), Image.LANCZOS)
        can = Image.new('RGBA', (FS, FS), (0, 0, 0, 0))
        can.paste(im, (round(FS / 2 - cx * s), round(FS / 2 - cy * s)))
        out.append(can)
    print(f'{len(out)} frames, scale {s:.3f}, body at {cx:.0f},{cy:.0f}')
    return out


def save(fr, name, ms):
    p = os.path.join(OUT, name)
    fr[0].save(p, 'webp', save_all=True, append_images=fr[1:], duration=ms, loop=0, quality=82, method=6)
    print(f'{name:16} {len(fr):3} frames x {ms} ms = {len(fr) * ms / 1000:.2f} s/beat  {os.path.getsize(p) // 1024} KB')


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    fr = frames()
    # the source is slow motion (one beat = 152 frames = 5 s): thin it out
    # for speed rather than using tiny frame times (browsers treat <= 10 ms
    # as 100 ms)
    save(fr[::6], 'hover-slow.webp', 14)     # ~0.36 s per beat: flying down with purpose
    save(fr[::9], 'hover.webp', 13)          # ~0.22 s: from about a third in
    save(fr[::12], 'hover-flare.webp', 11)   # ~0.14 s: braking, hovering, landing (11 ms is the floor: <=10 ms frames play at 100 ms)
    save(fr[::9], 'takeoff.webp', 12)        # fastest (~0.2 s/beat): flapping away
