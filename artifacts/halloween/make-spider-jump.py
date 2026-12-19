#!/usr/bin/python3
"""The JUMP sprite for the Halloween spider (double-click it on the desk):
the black spider photo Robb supplied (spider-jump-source.png, facing the
viewer on white), cut out of its white background at high resolution (640 px),
because the jump blows it up to fill the screen, then split into a body
layer + 8 leg layers so the legs can flail (spider-jump-body.webp,
spider-leg-<l1..r4>.webp; hips printed for halloween.ts LEGS).

Alpha from darkness against the white: the soft grey shadow (L > ~205) drops
out, the fine leg hairs stay partly see-through; colour is un-mixed from the
white so edges don't carry a light fringe.

    /usr/bin/python3 artifacts/halloween/make-spider-jump.py
"""
import os
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = HERE.rsplit('/artifacts', 1)[0]
src = Image.open(f'{HERE}/spider-jump-source.png').convert('RGB')
a = np.asarray(src, np.float32)
L = a.mean(-1)
alpha = np.clip((212 - L) / 70, 0, 1)        # solid below L ~142 (the whole body)
al = np.maximum(alpha, 0.05)[..., None]
rgb = np.clip((a - 255 * (1 - al)) / al, 0, 255)
# the spider is black: anything still PALE after un-mixing is the photo's soft
# shadow on white (it showed as a grey patch around the fangs at full size)
uL = rgb.mean(-1)
alpha = alpha * np.clip((150 - uL) / 40, 0, 1)
# glossy BLACK, not the render's charcoal grey (it read as grey / see-through
# over the bright desk); highlights kept, just deeper
rgb = 255 * (rgb / 255) ** 1.45 * 0.8
out = Image.fromarray(np.dstack([rgb, alpha * 255]).astype(np.uint8))
bbox = out.getchannel('A').point(lambda v: 255 if v > 8 else 0).getbbox()
x0, y0, x1, y1 = bbox
side = max(x1 - x0, y1 - y0) + 8
cx, cy = (x0 + x1) // 2, (y0 + y1) // 2
sq = Image.new('RGBA', (side, side), (0, 0, 0, 0))
sq.paste(out.crop((cx - side // 2, cy - side // 2, cx + side // 2, cy + side // 2)), (0, 0))
sq = sq.resize((640, 640), Image.LANCZOS)
print('bbox', bbox)

# ---- moving legs: split into a body layer + 8 leg layers -------------------
# Leg paths traced on the 640 px cutout (hip -> knee -> ... -> tip). Every leg
# pixel goes to its nearest path; the body (abdomen, cephalothorax, face +
# palps) is its own layer drawn ON TOP, hiding the hips, so each leg can swing
# around its hip without opening a seam.
from PIL import ImageDraw, ImageFilter
LEGS = {
    'l1': [(262, 238), (230, 150), (210, 85), (183, 115)],
    'r1': [(375, 238), (410, 150), (432, 85), (453, 117)],
    'l2': [(268, 252), (175, 195), (80, 215), (22, 273)],
    'r2': [(370, 252), (460, 197), (540, 212), (596, 273)],
    'l3': [(265, 273), (180, 272), (80, 340), (5, 435)],
    'r3': [(373, 273), (465, 272), (560, 325), (633, 402)],
    'l4': [(272, 300), (215, 345), (175, 440), (175, 553)],
    'r4': [(365, 300), (430, 345), (485, 440), (487, 553)],
}
S = 640
A = np.asarray(sq, np.float32)
body = Image.new('L', (S, S), 0)
d = ImageDraw.Draw(body)
d.ellipse((318 - 64, 175 - 64, 318 + 64, 175 + 64), fill=255)            # abdomen
d.ellipse((320 - 56, 282 - 48, 320 + 56, 282 + 48), fill=255)            # cephalothorax
d.polygon([(278, 300), (362, 300), (372, 330), (366, 405), (274, 405), (268, 330)], fill=255)  # face + palps
bodym = np.asarray(body.filter(ImageFilter.GaussianBlur(2)), np.float32) / 255

yy, xx = np.mgrid[0:S, 0:S].astype(np.float32)
def seg_dist(p, q):
    px, py = p; qx, qy = q
    vx, vy = qx - px, qy - py
    t = np.clip(((xx - px) * vx + (yy - py) * vy) / (vx * vx + vy * vy), 0, 1)
    return np.hypot(xx - (px + t * vx), yy - (py + t * vy))
dist = np.stack([np.min([seg_dist(a, b) for a, b in zip(pts, pts[1:])], axis=0) for pts in LEGS.values()])
owner = dist.argmin(0)
out_dir = f'{ROOT}/code/public/halloween'
Image.fromarray(np.dstack([A[..., :3], A[..., 3] * bodym]).astype(np.uint8)).save(f'{out_dir}/spider-jump-body.webp', 'webp', quality=86, method=6)
# NO GAPS as the legs swing: (1) a static solid-black UNDERLAY behind the
# legs, the spider's silhouette around the body grown a little, so nothing
# opens between neighbouring legs near the hips; (2) each leg layer gets a
# black STUB from its hip in to the body's centre (under the body layer), so
# no swing angle ever exposes the cut end of a leg.
CX, CY = 320, 282
near = (np.hypot(xx - CX, yy - CY) < 78) & (yy < 318)       # the hip zone only (not the palps)
under = Image.fromarray(((A[..., 3] > 120) & near).astype(np.uint8) * 255).filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.GaussianBlur(1.5))
ua = np.asarray(under, np.float32)
Image.fromarray(np.dstack([np.full((S, S, 3), 10, np.float32), ua]).astype(np.uint8)).save(f'{out_dir}/spider-jump-under.webp', 'webp', quality=86, method=6)
hips = {}
for k, (name, pts) in enumerate(LEGS.items()):
    m = (owner == k).astype(np.float32) * (dist[k] < 40)
    la = A[..., 3] * m
    stub = Image.new('L', (S, S), 0)
    ImageDraw.Draw(stub).line([pts[0], (CX, CY)], fill=255, width=22)
    st = np.asarray(stub.filter(ImageFilter.GaussianBlur(1)), np.float32)
    lrgb = np.where((st > la)[..., None], 10, A[..., :3])
    la = np.maximum(la, st)
    Image.fromarray(np.dstack([lrgb, la]).astype(np.uint8)).save(f'{out_dir}/spider-leg-{name}.webp', 'webp', quality=86, method=6)
    hips[name] = (round(pts[0][0] / S * 100, 1), round(pts[0][1] / S * 100, 1))
print('hips (% of the sprite):', hips)
