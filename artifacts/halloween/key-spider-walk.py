import os
from collections import deque
from PIL import Image, ImageFilter, ImageDraw
import numpy as np
fs = sorted(os.listdir('raw')); out = []
C = 760; prev = None
def blobs(m, step=4):
    lab = np.zeros(m.shape, np.int32); res = []; k = 0; H, W = m.shape
    ys, xs = np.nonzero(m)
    for y0, x0 in zip(ys[::step], xs[::step]):
        if lab[y0, x0]: continue
        k += 1; q = deque([(y0, x0)]); lab[y0, x0] = k; pts = []
        while q:
            y, x = q.popleft(); pts.append((y, x))
            for y2, x2 in ((y+1,x),(y-1,x),(y,x+1),(y,x-1)):
                if 0 <= y2 < H and 0 <= x2 < W and m[y2, x2] and not lab[y2, x2]:
                    lab[y2, x2] = k; q.append((y2, x2))
        res.append((k, len(pts), np.array(pts)))
    return lab, res
for f in fs:
    im = Image.open('raw/' + f).convert('RGB'); a = np.asarray(im).astype(np.float32); H, W = a.shape[:2]
    L = a.mean(2)
    small = Image.fromarray(L.astype(np.uint8)).resize((240, 135), Image.BOX).filter(ImageFilter.MaxFilter(25)).filter(ImageFilter.MedianFilter(9))
    bg = np.asarray(small.resize(im.size, Image.BICUBIC).filter(ImageFilter.GaussianBlur(20))).astype(np.float32)
    alpha = np.clip((bg - L - 18) / 45, 0, 1)
    # the spider is brown/black; dark leaves behind it are green: never spider
    green = a[..., 1] - np.maximum(a[..., 0], a[..., 2])
    alpha *= np.clip(1 - (green - 4) / 10, 0, 1)
    lab, res = blobs(alpha > 0.4)
    big = [r for r in res if r[1] > 4000]
    if prev is not None and big:
        pick = min(big, key=lambda r: np.hypot(r[2][:, 0].mean() - prev[0], r[2][:, 1].mean() - prev[1]) - r[1] / 2000)
    else:
        pick = max(res, key=lambda r: r[1])
    keepm = lab == pick[0]
    keep = Image.fromarray((keepm * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(7)).filter(ImageFilter.GaussianBlur(1.5))
    alpha *= np.asarray(keep).astype(np.float32) / 255
    # fill only SMALL holes (the abdomen's lighter markings), never the big gaps between legs
    hm = Image.fromarray(((alpha < 0.5) * 255).astype(np.uint8)).copy()
    ImageDraw.floodfill(hm, (0, 0), 128); ImageDraw.floodfill(hm, (W - 1, H - 1), 128); ImageDraw.floodfill(hm, (0, H - 1), 128); ImageDraw.floodfill(hm, (W - 1, 0), 128)
    holes = np.asarray(hm) == 255
    hl, hres = blobs(holes, 1)
    for k, n, pts in hres:
        if n < 2500: alpha[pts[:, 0], pts[:, 1]] = 1.0
    alpha = np.asarray(Image.fromarray((alpha * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.7))).astype(np.float32) / 255
    core = np.asarray(Image.fromarray(((alpha > 0.9) * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(15)))
    cy, cx = [v.mean() for v in np.nonzero(core)] if core.any() else (H / 2, W / 2)
    prev = (cy, cx)
    al = np.maximum(alpha, 0.2)[..., None]
    rgb = np.where(alpha[..., None] > 0.95, a, np.clip((a - bg[..., None] * (1 - al)) / al, 0, 255))
    rgb[..., 1] = np.minimum(rgb[..., 1], np.maximum(rgb[..., 0], rgb[..., 2]) * 1.05)
    o = Image.fromarray(np.dstack([rgb, alpha * 255]).astype(np.uint8))
    x0, y0 = int(cx - C / 2), int(cy - C / 2)
    can = Image.new('RGBA', (C, C), (0, 0, 0, 0)); can.paste(o.crop((x0, y0, x0 + C, y0 + C)), (0, 0))
    out.append(can.resize((260, 260), Image.LANCZOS))
os.makedirs('keyed2', exist_ok=True)
for i, f in enumerate(out): f.save(f'keyed2/{i:03d}.png')
print(len(out))
