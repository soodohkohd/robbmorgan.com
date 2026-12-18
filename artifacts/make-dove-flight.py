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
  takeoff.webp      the departure: seen from behind (#10845, 3D render, graded), ~0.12 s/beat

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
# take-off: a dove seen from BEHIND, flying away (#10845, a 3D render on pure
# black; the only back view available). One slow-motion wingbeat = the whole
# 6 s clip, which loops. Graded to the real dove's warm white, softened and
# grained a touch so it doesn't read as CG at its small, fast size.
VID_BACK = os.path.join(ROOT, 'artifacts', 'seagull', 'video', 'pixabay-10845-dove-back-black.mp4')
REAL_WHITE = np.array([210.0, 208.0, 204.0])   # the real (landing) dove's lit feathers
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


def frames(vid=VID, beat=BEAT, scale=None, core_center=False):
    d = tempfile.mkdtemp()
    a0, a1 = beat
    subprocess.run([FF, '-loglevel', 'error', '-y', '-i', vid,
                    '-vf', f"select='between(n\\,{a0 - 1}\\,{a1 - 1})',scale=1920:1080:flags=lanczos",
                    '-vsync', '0', os.path.join(d, '%04d.png')], check=True)
    fs = [key(os.path.join(d, f)) for f in sorted(os.listdir(d))]
    # one fixed crop for the whole beat (the bird's own bob stays in):
    # centered on the body, scaled so the median wingspan is SPAN px, or by
    # the given scale
    spans, cxs, cys = [], [], []
    for f in fs:
        al = f[..., 3] > 128
        ys, xs = np.nonzero(al)
        spans.append(xs.max() - xs.min())
        if core_center:     # side view: the body's solid core (wings eroded away; slow)
            small = Image.fromarray((al * 255).astype(np.uint8)).resize((480, 270))
            core = np.asarray(small.filter(ImageFilter.MinFilter(11))) > 0
            by, bx = np.nonzero(core)
            cxs.append(bx.mean() * 4); cys.append(by.mean() * 4)
        else:               # front view (the approved landing): the body column
            by, _ = np.nonzero(al[:, 900:1020])
            cxs.append((xs.max() + xs.min()) / 2); cys.append(by.mean())
    s = scale or SPAN / float(np.median(spans))
    cx, cy = float(np.median(cxs)), float(np.median(cys))
    out = []
    for f in fs:
        im = Image.fromarray(f).resize((round(1920 * s), round(1080 * s)), Image.LANCZOS)
        can = Image.new('RGBA', (FS, FS), (0, 0, 0, 0))
        can.paste(im, (round(FS / 2 - cx * s), round(FS / 2 - cy * s)))
        out.append(can)
    print(f'{len(out)} frames, scale {s:.3f}, body at {cx:.0f},{cy:.0f}')
    return out, s


def back_view(scale_span=250):
    """The back-view take-off beat: key on black, grade, crop, scale."""
    d = tempfile.mkdtemp()
    subprocess.run([FF, '-loglevel', 'error', '-y', '-i', VID_BACK, os.path.join(d, '%04d.png')], check=True)
    fs = sorted(os.listdir(d))[:-1]                     # last frame == first: loop
    rng = np.random.default_rng(7)
    keyed, spans, cxs, cys = [], [], [], []
    for f in fs:
        a = np.asarray(Image.open(os.path.join(d, f)).convert('RGB')).astype(np.float32)
        mx = a.max(2)
        alpha = np.clip((mx - 6) / 40, 0, 1)            # on pure black: brightness is coverage
        rgb = a / np.maximum(alpha, 0.05)[..., None]    # un-mix the black from the edges
        lum = np.clip(rgb.mean(2, keepdims=True) / 255, 0, 1)
        lum = lum ** 0.42 * 255                         # the render's grey mid-tones -> sunlit white (shading kept)
        rgb = lum * (REAL_WHITE / REAL_WHITE.max()) * 1.08   # lavender CG cast -> a bright, warm white
        rgb = rgb + rng.normal(0, 3.0, lum.shape)       # fine grain (real footage noise)
        al = Image.fromarray((alpha * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.9))
        im = Image.fromarray(np.dstack([rgb.clip(0, 255), np.asarray(al)]).astype(np.uint8))
        im = im.filter(ImageFilter.GaussianBlur(0.6))   # CG is too crisp
        keyed.append(im)
        ys, xs = np.nonzero(alpha > 0.5)
        spans.append(xs.max() - xs.min()); cxs.append(np.median(xs)); cys.append(np.median(ys))
    W, H = keyed[0].size
    s = scale_span / float(np.median(spans))
    cx, cy = float(np.median(cxs)), float(np.median(cys))
    out = []
    for im in keyed:
        im = im.resize((round(W * s), round(H * s)), Image.LANCZOS)
        can = Image.new('RGBA', (FS, FS), (0, 0, 0, 0))
        can.paste(im, (round(FS / 2 - cx * s), round(FS / 2 - cy * s)))
        out.append(can)
    print(f'back view: {len(out)} frames, scale {s:.3f}')
    return out


def save(fr, name, ms):
    p = os.path.join(OUT, name)
    fr[0].save(p, 'webp', save_all=True, append_images=fr[1:], duration=ms, loop=0, quality=82, method=6)
    print(f'{name:16} {len(fr):3} frames x {ms} ms = {len(fr) * ms / 1000:.2f} s/beat  {os.path.getsize(p) // 1024} KB')


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    fr, scale = frames()
    # the source is slow motion (one beat = 152 frames = 5 s): thin it out
    # for speed rather than using tiny frame times (browsers treat <= 10 ms
    # as 100 ms)
    save(fr[::9], 'hover-slow.webp', 13)     # ~0.22 s per beat: from the start, beating hard to slow itself down
    save(fr[::11], 'hover.webp', 12)         # ~0.17 s: from about a third in
    save(fr[::14], 'hover-flare.webp', 11)   # ~0.12 s: braking, hovering, landing (11 ms is the floor: <=10 ms frames play at 100 ms)
    # take-off: the back view, played fast (~0.12 s per beat)
    save(back_view()[::16], 'takeoff.webp', 11)
