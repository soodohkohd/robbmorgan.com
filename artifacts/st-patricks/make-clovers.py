"""The St. Patrick's window clings: green vinyl shamrocks, lit from behind. Only the OUTLINES come from a picture of clover leaves
(clover-source.png, made with ChatGPT); the inside is plain green vinyl with soft shading worked out from the shape: a little deeper
toward the rim and the middle, a faint fold down each leaf. REJECTED by Robb: a drawing with outlines and gloss ("cartoonish"), and
the photographed leaf itself with its pale inner band ("they didn't need to look like real clovers").
  .venv-blender/bin/python artifacts/st-patricks/make-clovers.py   -> code/public/st-patricks/clover-<1..4>.webp
Each picture is 280 px, the leaves' meeting point near its middle, the leaves about 200 px across."""
import os, numpy as np
from PIL import Image, ImageFilter
H = os.path.dirname(os.path.abspath(__file__)); out = H + '/../../code/public/st-patricks'; os.makedirs(out, exist_ok=True)
im = Image.open(H + '/clover-source.png').convert('RGB'); W, Hh = im.size; blur = lambda a, r: np.asarray(Image.fromarray((a.clip(0, 1) * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(r))) / 255
for n, (x, y) in enumerate([(0, 0), (1, 0), (0, 1), (1, 1)], 1):
    c = np.asarray(im.crop((x * W // 2, y * Hh // 2, (x + 1) * W // 2, (y + 1) * Hh // 2))).astype(float)
    a = np.clip((238 - c[..., 2]) / 70, 0, 1); solid = a > .97
    w = solid.astype(float); d = blur(w, 3); near = np.dstack([blur(c[..., k] / 255 * w, 3) for k in range(3)]) * 255 / np.maximum(d, 1e-3)[..., None]
    c = np.where(solid[..., None], c, near)
    # the leaves alone (the thin stem goes when the shape is shrunk and grown again): their middle and breadth
    m = Image.fromarray((solid * 255).astype('uint8')).filter(ImageFilter.MinFilter(21)).filter(ImageFilter.MaxFilter(21)); q = np.argwhere(np.asarray(m) > 0)
    (y0, x0), (y1, x1) = q.min(0), q.max(0); cy, cx = q.mean(0); r = max(x1 - x0, y1 - y0) / 200 * 140
    z = np.dstack([c, a * 255]).clip(0, 255).astype('uint8'); box = tuple(int(round(v)) for v in (cx - r, cy - r, cx + r, cy + r))
    s = Image.fromarray(z, 'RGBA').crop(box).resize((280, 280), Image.LANCZOS); al = np.asarray(s)[..., 3] / 255.; rgb = np.asarray(s)[..., :3].astype(float)
    # --- the vinyl: shading from the shape alone
    big = Image.fromarray((al * 255).astype('uint8')); lv = np.asarray(big.filter(ImageFilter.MinFilter(17)).filter(ImageFilter.MaxFilter(17))) / 255.      # (without the stem)
    deep = np.mean([blur(al, r) for r in (5, 11, 20)], 0); deep = np.clip((deep - .5) / .5, 0, 1)                    # 0 at the rim .. 1 well inside
    yy, xx = np.mgrid[:280, :280]; w = lv * (np.hypot(xx - 140, yy - 140) > 45); ang = np.arctan2(yy - 140, xx - 140)
    best = max(np.linspace(0, 2 * np.pi / 3, 120, endpoint=False), key=lambda t: (w * np.cos(3 * (ang - t))).sum())    # the three leaves' directions
    r = np.hypot(xx - 140, yy - 140); fold = np.zeros((280, 280)); side = np.zeros((280, 280))
    for k in range(3):
        t = best + k * 2 * np.pi / 3; along = (xx - 140) * np.cos(t) + (yy - 140) * np.sin(t); across = -(xx - 140) * np.sin(t) + (yy - 140) * np.cos(t)
        mine = np.cos(ang - t) > .5; fold += mine * np.exp(-(across / 2.6) ** 2) * np.clip((along - 6) / 20, 0, 1) * np.clip((78 - along) / 30, 0, 1); side += mine * np.tanh(across / 9)
    light = .84 + .22 * deep - .16 * np.exp(-(r / 24) ** 2) - .11 * blur(fold, .8) + .035 * side * np.clip(r / 40, 0, 1)
    rgb = np.array([52, 138, 62.]) * light[..., None] + np.array([26, 22, 4.]) * (deep * lv)[..., None]              # (thinner in the middle of a leaf: more daylight through it)
    rim = np.clip((blur(al, 3.2) - .06) / .2, 0, 1) * .12; A = al + rim * (1 - al); rgb = (rgb * al[..., None] + 246 * (rim * (1 - al))[..., None]) / np.maximum(A, 1e-3)[..., None]
    Image.fromarray(np.dstack([rgb, A * 255]).clip(0, 255).astype('uint8'), 'RGBA').save(f'{out}/clover-{n}.webp', 'webp', quality=90, method=6)
