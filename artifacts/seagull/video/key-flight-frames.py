import sys, os, subprocess
from PIL import Image, ImageFilter
import numpy as np
# seg.py video t0 t1 outdir  -> keyed, stabilized RGBA frames (gull centered on body)
vid, t0, t1, out = sys.argv[1], float(sys.argv[2]), float(sys.argv[3]), sys.argv[4]
raw = out + '_raw'; os.makedirs(raw, exist_ok=True); os.makedirs(out, exist_ok=True)
for f in os.listdir(raw): os.remove(os.path.join(raw, f))
subprocess.run(['/opt/homebrew/bin/ffmpeg', '-loglevel', 'error', '-y', '-ss', str(t0), '-t', str(t1 - t0), '-i', vid, os.path.join(raw, '%04d.png')], check=True)
C = int(os.environ.get("GULL_C", "520"))
prev = None
for n in sorted(os.listdir(raw)):
    im = Image.open(os.path.join(raw, n)).convert('RGB'); a = np.asarray(im).astype(np.float32)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    white = (a.min(2) > 175)
    m = Image.fromarray((white * 255).astype(np.uint8)).resize((im.width // 8, im.height // 8), Image.BOX)
    mb = np.asarray(m.filter(ImageFilter.BoxBlur(4))).astype(float)
    if prev is not None:
        yy, xx = np.mgrid[0:mb.shape[0], 0:mb.shape[1]]
        mb *= np.exp(-(((xx - prev[0]) ** 2 + (yy - prev[1]) ** 2) / (2 * 14 ** 2)))
    y, x = np.unravel_index(mb.argmax(), mb.shape); prev = (x, y)
    cx, cy = x * 8, y * 8
    bx = int(min(max(0, cx - C // 2), im.width - C)); by = int(min(max(0, cy - C // 2), im.height - C))
    c = a[by:by + C, bx:bx + C]
    r, g, b = c[..., 0], c[..., 1], c[..., 2]
    teal = (g + b) / 2 - r                     # water is strongly teal; gull is neutral / orange
    alpha = np.clip(1 - (teal - 22) / 30, 0, 1)
    # keep the main blob only
    hard = Image.fromarray(((alpha > 0.5) * 255).astype(np.uint8))
    from collections import deque
    h = np.asarray(hard) > 0; lab = np.zeros(h.shape, np.int32); best = (0, 0); k = 0
    for yy0 in range(0, C, 3):
        for xx0 in range(0, C, 3):
            if h[yy0, xx0] and not lab[yy0, xx0]:
                k += 1; q = deque([(yy0, xx0)]); lab[yy0, xx0] = k; cnt = 0
                while q:
                    yy1, xx1 = q.popleft(); cnt += 1
                    for y2, x2 in ((yy1+1,xx1),(yy1-1,xx1),(yy1,xx1+1),(yy1,xx1-1)):
                        if 0 <= y2 < C and 0 <= x2 < C and h[y2, x2] and not lab[y2, x2]:
                            lab[y2, x2] = k; q.append((y2, x2))
                if cnt > best[0]: best = (cnt, k)
    keep = Image.fromarray(((lab == best[1]) * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(7)).filter(ImageFilter.GaussianBlur(1.2))
    alpha = alpha * np.asarray(keep).astype(np.float32) / 255
    # despill teal from the edges: pull g/b down to r-ish neutral where translucent
    rgb = c.copy()
    edge = alpha < 0.98
    rgb[..., 1] = np.where(edge, np.minimum(g, r * 0.5 + (g + b) * 0.25 + 6), g)
    rgb[..., 2] = np.where(edge, np.minimum(b, r * 0.5 + (g + b) * 0.25 + 10), b)
    # stabilize on the body: centroid of bright, opaque pixels
    body = (alpha > 0.9) & (c.min(2) > 185)
    ys, xs = np.nonzero(body)
    oy, ox = (ys.mean(), xs.mean()) if len(ys) else (C / 2, C / 2)
    o = Image.fromarray(np.dstack([rgb, alpha * 255]).clip(0, 255).astype(np.uint8))
    can = Image.new('RGBA', (C, C), (0, 0, 0, 0)); can.paste(o, (int(C / 2 - ox), int(C / 2 - oy)), o)
    can.save(os.path.join(out, n))
print(len(os.listdir(out)), 'frames ->', out)
