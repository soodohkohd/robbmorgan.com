#!/usr/bin/python3
"""App screens for the iPhone on the desk (Robb, Dec 30 2026): code/public/phone/<app>.webp, FLAT, 360 x 780.

One screenshot per app, made as tall as an iPhone screen (blank areas of the app's own picture extended, nothing
stretched) and softened to the photo's sharpness. The page bends them to the phone's tilt itself (so a swipe
slides along the phone: landing/phone-screen/); phone/mask.webp cuts them to the screen's rounded corners and notch.
Prints the matrix numbers for PHONE_H in phone-screen.ts. BOX must match .phone-app in styles.scss.

Usage: /usr/bin/python3 artifacts/make-phone-apps.py
"""
import os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MOB = os.path.join(ROOT, 'code', 'public', 'mobile'); OUT = os.path.join(ROOT, 'code', 'public', 'phone')
BOX, K, SS = (1004, 684, 1196, 870), 3, 2                       # scene px, output scale, supersampling
Z = lambda x, y: (990 + x / 8, 680 + y / 8)                    # (measured on an 8x enlargement from scene px 990,680)
QUAD = [Z(595, 62), Z(1626, 182), Z(1349, 1491), Z(125, 1325)]    # the screen's corners, were they square: TL TR BR BL
NOTCH = [Z(*p) for p in ((829, 40), (834, 98), (846, 120), (868, 133), (1100, 160), (1322, 186), (1348, 178), (1360, 152), (1368, 100))]
W, H = 720, 1560                                               # an iPhone screen, 19.5 : 9

def life_clock():
    im = Image.open(os.path.join(MOB, 'life-clock', 'ss-1.png')).convert('RGB')
    im = im.resize((W, round(im.height * W / im.width)), Image.LANCZOS); k = W / 392
    add = H - im.height; a = add // 2; b = add - a
    y1, y2 = round(245 * k), round(445 * k)                      # its starfield, above and below the numbers: more of it
    out = Image.new('RGB', (W, H))
    top = im.crop((0, 0, W, y1)); out.paste(top, (0, 0))
    out.paste(im.crop((0, y1 - a, W, y1)).transpose(Image.ROTATE_180), (0, y1))
    out.paste(im.crop((0, y1, W, y2)), (0, y1 + a))
    out.paste(im.crop((0, y2, W, y2 + b)).transpose(Image.ROTATE_180), (0, y2 + a))
    out.paste(im.crop((0, y2, W, im.height)), (0, y2 + a + b))
    return out

def catch_fire():
    im = Image.open(os.path.join(MOB, 'catch-fire', 'ss-1.webp')).convert('RGB')
    out = Image.new('RGB', (W, H), im.getpixel((8, 8)))
    out.paste(im, (0, 96))                                        # (clear of the notch)
    ImageDraw.Draw(out).rounded_rectangle((250, H - 24, 470, H - 15), 5, fill=(150, 145, 140))
    return out

def talc():
    im = Image.open(os.path.join(MOB, 'talc', 'ss-2.png')).convert('RGB'); k = W / 392
    dark, white = im.getpixel((2, 2)), (255, 255, 255)
    im = im.resize((W, round(im.height * k)), Image.LANCZOS); r = lambda y: round(y * k)
    out = Image.new('RGB', (W, H), white); d = ImageDraw.Draw(out)
    d.rectangle((0, 0, W, r(36)), fill=dark)                          # the status bar, beside the notch
    out.paste(im.crop((0, 0, W, r(41))), (0, r(36)))
    out.paste(im.crop((0, r(95), W, r(560))), (0, r(77)))            # (without its test advertisement)
    foot = im.crop((0, r(560), W, im.height)); y = H - r(24) - foot.height
    out.paste(foot, (0, y)); d.rectangle((0, y + foot.height, W, H), fill=dark)
    d.rounded_rectangle((250, H - 24, 470, H - 15), 5, fill=(170, 170, 170))
    return out

def homography(src, dst):
    """The 3x3 (last term 1) that takes the points src to dst."""
    A, B = [], []
    for (u, v), (x, y) in zip(src, dst):
        A += [[u, v, 1, 0, 0, 0, -x * u, -x * v], [0, 0, 0, u, v, 1, -y * u, -y * v]]; B += [x, y]
    return np.linalg.solve(np.array(A, float), np.array(B, float))

os.makedirs(OUT, exist_ok=True)
FLAT = (360, 780)
for name, make in (('life-clock', life_clock), ('talc', talc), ('catch-fire', catch_fire)):
    im = make().resize(FLAT, Image.LANCZOS).filter(ImageFilter.GaussianBlur(1.0))
    a = np.asarray(im).astype(float) * 0.86 + np.array([17, 15, 14])      # glass in a room: no pure black, no pure white
    if name == 'talc': a *= 0.86                                            # (a white page: held back, or it glares on the dark desk)
    p = os.path.join(OUT, name + '.webp'); Image.fromarray(a.clip(0, 255).astype(np.uint8)).save(p, 'webp', quality=88, method=6); print(name, os.path.getsize(p))

s = K * SS; size = ((BOX[2] - BOX[0]) * s, (BOX[3] - BOX[1]) * s)
at = lambda pts: [((x - BOX[0]) * s, (y - BOX[1]) * s) for x, y in pts]
mask = Image.new('L', (W, H), 0); ImageDraw.Draw(mask).rounded_rectangle((0, 0, W - 1, H - 1), 84, fill=255)
back = homography(at(QUAD), ((0, 0), (W, 0), (W, H), (0, H)))
mask = mask.transform(size, Image.PERSPECTIVE, back.tolist(), Image.BICUBIC).filter(ImageFilter.MaxFilter(9))   # (a hair past the screen, in black: a line of wallpaper showed round it)
ImageDraw.Draw(mask).polygon(at(NOTCH), fill=0)
mask = mask.filter(ImageFilter.GaussianBlur(0.3 * s)).resize((size[0] // SS, size[1] // SS), Image.LANCZOS)
out = Image.new('RGBA', mask.size, (0, 0, 0, 0)); out.putalpha(mask); out.save(os.path.join(OUT, 'mask.webp'), 'webp', lossless=True)
h = homography(((0, 0), (FLAT[0], 0), FLAT, (0, FLAT[1])), [(x - BOX[0], y - BOX[1]) for x, y in QUAD])
print('PHONE_H = [' + ', '.join(f'{v:.8g}' for v in h) + '];')
