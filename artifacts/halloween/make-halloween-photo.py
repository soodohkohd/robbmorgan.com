#!/usr/bin/python3
"""Halloween version of Robb's desk-frame photo (tag `halloween-photo`).

Recolours Robb's OWN photo (code/public/robb-morgan.webp) toward a ghoulish
"afterlife" look: purple hair, pale green-grey skin with dark sunken eye
sockets, and a green glow behind him. The fan-art reference Robb showed is
NOT used; nothing here is copied from it.

Masks are traced by hand (1024 px source coords) and feathered; the hair is
also keyed by its low saturation, the skin by its warmth (r - b), so the
grey-blue shirt and the beige wall map stay out of them.

    /usr/bin/python3 artifacts/halloween/make-halloween-photo.py
"""
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = __file__.rsplit('/artifacts/', 1)[0]
SRC = f'{ROOT}/code/public/robb-morgan.webp'
OUT_PNG = f'{ROOT}/artifacts/halloween/robb-halloween.png'
OUT_WEBP = f'{ROOT}/code/public/halloween/robb-morgan-halloween.webp'

PERSON = [  # traced on a 2x zoom; head top hugs the hair tips
    (158, 436), (152, 400), (144, 350), (136, 290), (131, 228), (143, 165), (156, 135), (171, 105),
    (191, 80), (211, 60), (241, 45), (266, 32), (306, 22), (331, 35), (376, 55), (421, 85), (456, 110),
    (491, 135), (511, 160), (531, 195), (546, 230), (551, 270), (556, 310), (563, 350), (568, 380),
    (583, 372), (591, 400), (593, 440), (586, 480), (571, 520), (562, 560), (566, 582), (600, 600),
    (700, 630), (820, 650), (900, 700), (1000, 760), (1023, 800), (1023, 1023), (0, 1023), (0, 880),
    (40, 780), (100, 700), (170, 640), (240, 630), (230, 592), (200, 562), (184, 530), (160, 484)]
# Everything above the hairline (intersected with PERSON and the hair key).
HAIR = [(110, 420), (110, 0), (620, 0), (620, 420), (560, 400), (545, 385), (530, 360), (518, 300),
        (513, 225), (506, 195), (486, 170), (446, 150), (396, 137), (346, 130), (296, 132), (246, 145),
        (211, 165), (198, 200), (196, 280), (196, 350), (196, 395), (170, 420)]
EYES = [((286, 378), (88, 60)), ((458, 356), (86, 58))]     # socket centre, radii
IRIS = [((282, 374), 20), ((456, 349), 20)]
GLOW_C, GLOW_R = (360, 300), 620


def poly_mask(pts, blur):
    m = Image.new('L', (1024, 1024), 0)
    ImageDraw.Draw(m).polygon(pts, fill=255)
    return np.asarray(m.filter(ImageFilter.GaussianBlur(blur)), np.float32) / 255


def ellipse_soft(c, r, power=1.0):
    yy, xx = np.mgrid[0:1024, 0:1024].astype(np.float32)
    d = np.sqrt(((xx - c[0]) / r[0]) ** 2 + ((yy - c[1]) / r[1]) ** 2)
    return np.clip(1 - d, 0, 1) ** power


src = Image.open(SRC).convert('RGB').resize((1024, 1024))
rgb = np.asarray(src, np.float32) / 255
r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
L = 0.299 * r + 0.587 * g + 0.114 * b
mx, mn = rgb.max(-1), rgb.min(-1)
sat = (mx - mn) / np.maximum(mx, 1e-4)

# Hair key (r - b on a lightly blurred copy): hair, light or dark, is neutral
# to cool (r-b < +0.03); skin is warm (> +0.2). The wall is kept out by the
# traced PERSON outline, not by colour (its white areas are as neutral as hair).
soft = np.asarray(src.filter(ImageFilter.GaussianBlur(1.5)), np.float32) / 255
rb = soft[..., 0] - soft[..., 2]
hairkey = np.clip((0.09 - rb) / 0.05, 0, 1)
person = poly_mask(PERSON, 2)
# the light rim of wall just inside the traced outline: beige, pale, not very
# saturated, and warmer than hair (r-b > ~0.04) but much cooler than skin
inner = (person > 0.3) & (poly_mask(PERSON, 13) < 0.99)
smx, smn = soft.max(-1), soft.min(-1)
ssat = (smx - smn) / np.maximum(smx, 1e-4)
sL = soft @ np.array([0.299, 0.587, 0.114], np.float32)
wall = (np.clip((rb - 0.042) / 0.014, 0, 1)   # the white hair is r-b <= ~0.03, this wall >= 0.055
         * np.clip((0.18 - rb) / 0.03, 0, 1)
        * np.clip((0.2 - ssat) / 0.05, 0, 1) * np.clip((sL - 0.5) / 0.08, 0, 1))
yy0, xx0 = np.mgrid[0:1024, 0:1024]
# right side of the head (temple, warm grey sideburn, pale ear): those read
# like wall to the key, and the outline there is traced tight, so skip it
ear = (xx0 > 470) & (yy0 > 140) & (yy0 < 560)
person = person * (1 - np.where(inner & ~ear, wall, 0))
# Left side of the head (x < 205, y 90..445): a pale strip of wall sits inside
# the outline between the hair and the ear. The hair there is DARK below
# y 200, so anything bright is wall; above it the tips are light grey (cool),
# so only the warm beige goes.
left = ((xx0 < 205) & (yy0 > 90) & (yy0 < 445)) | ((xx0 < 252) & (yy0 >= 445) & (yy0 < 650))   # + the shadowed ear / jaw edge
bright = np.clip((sL - 0.45) / 0.1, 0, 1) * np.clip((0.18 - rb) / 0.03, 0, 1)
warmish = np.clip((rb - 0.02) / 0.02, 0, 1)
lwall = np.where(yy0 >= 200, bright, bright * warmish)
person = person * (1 - np.where(left, lwall, 0))
person = np.asarray(Image.fromarray((person * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.0)), np.float32) / 255
hair = poly_mask(HAIR, 3) * hairkey * person
warm = np.clip((r - b - 0.04) / 0.10, 0, 1)                            # skin is warm, the shirt cool
skin = person * warm * (1 - hair)
bg = 1 - person

out = rgb.copy()

# background: the wall map sinks into dark, with an eerie green glow behind the head
yy, xx = np.mgrid[0:1024, 0:1024].astype(np.float32)
glow = np.clip(1 - np.hypot(xx - GLOW_C[0], yy - GLOW_C[1]) / GLOW_R, 0, 1) ** 1.6
tex = 0.8 + 0.2 * L                                                  # keep a ghost of the map
bgc = (np.array([0.03, 0.07, 0.04]) + glow[..., None] * np.array([0.30, 0.95, 0.42])) * tex[..., None]
out = out * (1 - bg[..., None]) + bgc * bg[..., None]

# skin: pale, bloodless green-grey; a touch of contrast so the face keeps its shape
Ls = np.clip((L - 0.5) * 1.12 + 0.56, 0, 1)
skinc = Ls[..., None] * np.array([0.82, 0.92, 0.80]) + 0.02
out = out * (1 - 0.88 * skin[..., None]) + skinc * (0.88 * skin[..., None])

# dark, sunken eye sockets (soft purple-black), irises spared
sock = np.zeros_like(L)
for c, rr in EYES:
    sock = np.maximum(sock, ellipse_soft(c, rr, 0.9))
for c, rad in IRIS:
    sock *= 1 - ellipse_soft(c, (rad, rad), 0.6)
sock *= person
shade = np.array([0.42, 0.30, 0.44])
out = out * (1 - 0.95 * sock[..., None]) + out * shade * (0.95 * sock[..., None])

# hair: violet, darker in the shadows, brighter purple on the highlights
# luminance through a gradient: shadows deep violet, mids purple, the silver
# highlights a pale lavender, so the strands keep their texture
stops_L = np.array([0.0, 0.25, 0.55, 0.8, 1.0])
stops_c = np.array([[0.06, 0.02, 0.10], [0.24, 0.07, 0.36], [0.52, 0.22, 0.72],
                    [0.72, 0.46, 0.88], [0.90, 0.78, 0.98]])
hairc = np.stack([np.interp(L, stops_L, stops_c[:, k]) for k in range(3)], -1)
hairc = 0.72 * hairc + 0.28 * (L[..., None] * np.array([0.78, 0.74, 0.82]))   # less neon: dyed, not painted
out = out * (1 - 0.95 * hair[..., None]) + hairc * (0.95 * hair[..., None])

# the shirt and everything on him catch a little of the green light
rim = person * (1 - skin) * (1 - hair) * 0.18
out = out * (1 - rim[..., None]) + (out * np.array([0.8, 1.05, 0.85])) * rim[..., None]

img = Image.fromarray((np.clip(out, 0, 1) * 255).astype(np.uint8))
img.save(OUT_PNG)
img.save(OUT_WEBP, 'webp', quality=85, method=6)
print('wrote', OUT_PNG, OUT_WEBP)
