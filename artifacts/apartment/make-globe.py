#!/usr/bin/env python3
"""THE GLOBE in the bedroom (bed-s) spins (Robb; code: rooms/globe.ts). The picture's own globe shows one side of a map the image model made up, so its
surface is taken apart into MAP and LIGHT:
  public/rooms/globe-map.webp          the whole world, sepia, 2048 x 1024 (longitude -180..180, latitude 90..-90); what the ball's paper is multiplied by.
                                       Coasts, borders, lakes: Natural Earth 1:50m, public domain (globe/world.json). Lettering: the oceans, continents, larger countries.
  public/rooms/globe-<light>.webp      the bare paper ball as it is lit at that hour (every picture of bed-s: 4 hours + 2 dull), BOX of the view
  public/rooms/globe-front.png         alpha: where the ball shows (not behind the wooden ring, the posts, the axle's cap)
   ../../.venv-blender/bin/python make-globe.py [map|light]      Rerun `light`, then make-flash.py, when bed-s changes."""
import json, os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from scipy import ndimage as nd
H = os.path.dirname(os.path.abspath(__file__)); PUB = H + '/../../code/public/rooms/'
BOX = (896, 572, 236, 244)                                    # x, y, w, h in the 1536 x 1024 picture
C = (1014.0, 694.5, 109.2, 113.6)                             # the ball: middle, half-width, half-height
def world():
    K = 4; W, HH = 2048 * K, 1024 * K; w = json.load(open(H + '/globe/world.json')); X = lambda p: [((x + 180) / 360 * W, (90 - y) / 180 * HH) for x, y in p]
    rng = np.random.default_rng(4); im = Image.new('RGB', (W, HH), (255, 250, 238)); d = ImageDraw.Draw(im)
    TONE = [(150, 134, 112), (163, 145, 120), (141, 126, 106), (172, 150, 120), (155, 141, 122), (146, 128, 102), (166, 152, 130), (158, 136, 108), (149, 137, 119)]; OWN = {'China': (214, 163, 112), 'Brazil': (205, 160, 114), 'Kazakhstan': (188, 160, 128), 'Canada': (168, 150, 124), 'Australia': (196, 158, 118), 'Greenland': (212, 200, 176), 'Antarctica': (214, 203, 180), 'United States of America': (158, 138, 110), 'Russia': (146, 131, 110)}
    land = Image.new('L', (W, HH)); ld = ImageDraw.Draw(land)
    for c in w['countries']:
        for p in c['p']: ld.polygon(X(p[0]), fill=255); [ld.polygon(X(q), fill=0) for q in p[1:] if c['n'] not in ('South Africa',)]
    small = land.resize((W // 4, HH // 4), Image.BOX); far = np.asarray(small.filter(ImageFilter.GaussianBlur(9))).astype(float) / 255; sea = np.asarray(im.resize((W // 4, HH // 4))).astype(float) * (1 - .34 * far[..., None] * np.array([.55, .8, 1.0]))      # (the old maps' shaded shore)
    im = Image.fromarray(sea.clip(0, 255).astype('uint8')).resize((W, HH), Image.BICUBIC); d = ImageDraw.Draw(im)
    for lon in range(-180, 181, 15): d.line(X([(lon, 82), (lon, -82)]), fill=(196, 180, 150), width=3)
    for lat in range(-75, 76, 15): d.line(X([(-180, lat), (180, lat)]), fill=(196, 180, 150) if lat else (128, 104, 74), width=3 if lat else 8)
    for c in w['countries']:
        for p in c['p']: d.polygon(X(p[0]), fill=OWN.get(c['n'], TONE[c['c'] % 9]))
    for c in w['countries']:
        for p in c['p']: d.line(X(p[0]), fill=(104, 86, 64), width=5, joint='curve')
    for p in w['lakes']: d.polygon(X(p[0]), fill=(238, 224, 198), outline=(104, 86, 64))
    coast = np.asarray(land.filter(ImageFilter.MaxFilter(7))).astype(int) - np.asarray(land.filter(ImageFilter.MinFilter(5))).astype(int); a = np.asarray(im).astype(float); a = np.where((coast > 128)[..., None], a * .25 + np.array([72, 56, 38]) * .75, a); im = Image.fromarray(a.astype('uint8'))
    B = '/System/Library/Fonts/Supplemental/Baskerville.ttc'
    def name(t, lon, lat, h, gap=.0, ital=False, col=(66, 50, 34), bold=False, turn=0):
        """h: height of a capital in degrees; stretched as the map is, so that it reads right on the ball. gap: between letters, in heights."""
        px = h / 180 * HH / .67; f = ImageFont.truetype(B, int(px), index=(3 if ital else 1) if not bold else 4 if not ital else 5); lines = t.split('/'); ims = []
        for s in lines:
            w_ = sum(f.getlength(ch) + gap * px for ch in s) - gap * px; m = Image.new('L', (int(w_ + px), int(px * 1.5))); q = ImageDraw.Draw(m); x = px / 2
            for ch in s: q.text((x, px * .1), ch, 255, font=f); x += f.getlength(ch) + gap * px
            ims.append(m)
        ww = max(m.width for m in ims); step = int(px * 1.35); m = Image.new('L', (ww, step * len(ims) + int(px * .3))); [m.paste(i, ((ww - i.width) // 2, k * step), i) for k, i in enumerate(ims)]
        m = m.resize((int(m.width / np.cos(np.radians(lat))), m.height), Image.LANCZOS); m = m.rotate(turn, expand=True, resample=Image.BICUBIC) if turn else m; x, y = X([(lon, lat)])[0]; im.paste(col, (int(x - m.width / 2), int(y - m.height / 2)), m)
    SEA, LAND = (104, 78, 50), (48, 36, 24)
    for t, lon, lat, h in (('NORTH/ATLANTIC/OCEAN', -40, 30, 3.0), ('SOUTH/ATLANTIC/OCEAN', -14, -26, 3.0), ('INDIAN/OCEAN', 77, -22, 3.3), ('NORTH/PACIFIC/OCEAN', -160, 28, 3.3), ('SOUTH/PACIFIC/OCEAN', -125, -28, 3.3), ('SOUTHERN OCEAN', 60, -60, 2.3), ('SOUTHERN OCEAN', -120, -61, 2.3), ('ARCTIC OCEAN', 10, 81.5, 1.8)): name(t, lon, lat, h, .22, True, SEA)
    for t, lon, lat, h, g in (('AFRICA', 21, 6, 3.8, .3), ('EUROPE', 22, 50, 2.5, .22), ('ASIA', 93, 52.5, 3.4, .7), ('NORTH/AMERICA', -101, 47, 3.0, .28), ('SOUTH/AMERICA', -57, -6, 2.9, .2), ('AUSTRALIA', 134, -25, 2.8, .16), ('ANTARCTICA', 90, -77, 2.2, .3)): name(t, lon, lat, h, g, False, LAND, True)
    for t, lon, lat, h in (('Russia', 98, 64, 2.2), ('China', 103, 34, 2.3), ('India', 78.5, 22, 2.0), ('Canada', -105, 58, 2.1), ('United States', -99, 37.5, 1.7), ('Mexico', -102.5, 24, 1.5), ('Greenland', -41, 72, 1.9), ('Brazil', -50, -18.5, 1.8), ('Argentina', -65.5, -35, 1.4), ('Colombia', -73, 4, 1.1), ('Chile', -78, -33, 1.2),
        ('Egypt', 30, 26.5, 1.4), ('Algeria', 2.5, 28, 1.5), ('Sudan', 30, 15, 1.3), ('Congo', 23.5, -3, 1.4), ('South Africa', 24, -30, 1.1), ('Madagascar', 53, -19, 1.1), ('Arabia', 45, 23.5, 1.5), ('Persia', 54, 32.5, 1.3), ('France', 2.4, 46.6, 1.1), ('Spain', -3.7, 40, 1.1), ('Japan', 145, 37, 1.3), ('Indonesia', 114, -9.8, 1.2), ('New Zealand', 178 - 10, -48.5, 1.2), ('Iceland', -19, 67.6, 1.0), ('Hawaii', -155, 17, 1.1), ('Bay of Bengal', 88.5, 14, 1.1), ('Arabian Sea', 63.5, 15, 1.2), ('Mediterranean', 17, 34.6, 1.0), ('Caribbean', -75, 15, 1.1), ('Gulf of Mexico', -90, 25.5, 1.0), ('Tasman Sea', 160, -38, 1.2), ('Coral Sea', 155, -16, 1.2), ('Bering Sea', -178 + 4, 58, 1.2)): name(t, lon, lat, h, .04, t.split()[-1] in ('Sea', 'Bengal', 'Mexico', 'Caribbean', 'Mediterranean') and t != 'Mexico', LAND if t not in () else SEA)
    a = np.asarray(im.resize((2048, 1024), Image.LANCZOS)).astype(float); n = nd.gaussian_filter(rng.normal(size=(1024, 2048)), 14, mode='wrap'); n2 = nd.gaussian_filter(rng.normal(size=(1024, 2048)), 1.1, mode='wrap'); a *= (1 + .014 * n / n.std() + .013 * n2 / n2.std())[..., None]
    Image.fromarray(a.clip(0, 255).astype('uint8')).save(PUB + 'globe-map.webp', 'webp', quality=82, method=6); print('map', os.path.getsize(PUB + 'globe-map.webp') // 1024, 'KB')
# ---- the ball as it is lit. Outlines in px of a 6x enlargement from (880, 560), as traced
Z = lambda p: [(880 + x / 6, 560 + y / 6) for x, y in p]
RING_TOP = [(60, 868), (150, 895), (250, 917), (400, 940), (600, 959), (800, 967), (1000, 964), (1200, 946), (1350, 922), (1455, 893), (1560, 860)]
RING_FOOT = [(1560, 1000), (1420, 1052), (1345, 1064), (1130, 1086), (900, 1097), (700, 1097), (450, 1085), (300, 1070), (165, 1046), (60, 1010)]
POST = [(1130, 1040), (1130, 1138), (1168, 1160), (1168, 1390), (1172, 1425), (1180, 1500), (1310, 1500), (1310, 1390), (1312, 1160), (1348, 1140), (1348, 1040)]
CAP = [(770, 60), (770, 118), (790, 127), (846, 132), (905, 128), (922, 118), (922, 60)]
FOOT = [(745, 1486), (875, 1486), (875, 1560), (745, 1560)]
def mask(k=1):
    """Where the ball shows, 0..1, in BOX, k px to a px."""
    x0, y0, w, h = BOX; q = 8; T = lambda p: [((x - x0) * k * q, (y - y0) * k * q) for x, y in p]; m = Image.new('L', (w * k * q, h * k * q)); d = ImageDraw.Draw(m); cx, cy, rx, ry = C
    d.ellipse([*T([(cx - rx, cy - ry)])[0], *T([(cx + rx, cy + ry)])[0]], fill=255)
    for p in (RING_TOP + RING_FOOT, POST, CAP, FOOT): d.polygon(T(Z(p)), fill=0)
    return np.asarray(m.resize((w * k, h * k), Image.BOX)).astype(float) / 255
def light():
    x0, y0, w, h = BOX; m = mask(); inside = nd.binary_erosion(m > .95, iterations=2); yy, xx = np.mgrid[:h, :w]; u, v = (xx + x0 - C[0]) / C[2], (yy + y0 - C[1]) / C[3]; low = yy + y0 > 560 + 1000 / 6; day = None
    for t in ('morning', 'afternoon', 'evening', 'night', 'dull-afternoon', 'dull-evening'):
        a = np.asarray(Image.open(f'{PUB}bed-s-{t}.webp').convert('RGB')).astype(float)[y0:y0 + h, x0:x0 + w]; L = a @ [.3, .59, .11]
        if day is None:      # the sea, from the morning's even light: near the brightest of what is round it, and not the orange of China
            top = nd.percentile_filter(np.where(inside, L, 0), 88, 27); sat = a[..., 0] / np.maximum(a[..., 2], 1); day = inside & (L > .80 * top) & (L > 110); ref = np.median(sat[day]); day &= sat < ref * 1.18; lab, n = nd.label(day); s = nd.sum(day, lab, range(1, n + 1)); day = np.isin(lab, 1 + np.flatnonzero(s > 60))
        out = np.zeros_like(a); G = nd.gaussian_filter
        for half in (low, ~low):      # above and below the ring: a smooth ball's shade (nothing of the old land may stay as a ghost), one colour turning gently across it
            on = day & half; X = np.stack([u ** i * v ** j for i in range(4) for j in range(4 - i)], -1); y = np.log(np.maximum(nd.grey_dilation(G(L, .7), 3), 1)); w8 = on.astype(float)
            for _ in range(8): W = np.sqrt(w8[on])[:, None]; R = np.eye(X.shape[-1]) * 2.2; R[0, 0] = 0; r = np.linalg.lstsq(np.concatenate([X[on] * W, R]), np.concatenate([y[on] * W[:, 0], np.zeros(len(R))]), rcond=None)[0]; e = y - X @ r; w8 = on * np.where(e < 0, np.exp(-(e / .05) ** 2), np.exp(-(e / .16) ** 2))
            e = np.where(on, np.clip(e, -.03, .3), 0) * (w8 > .15); near = G(e, 6) / (G((w8 > .15).astype(float), 6) + .12); lum = np.exp(X @ r + near.clip(-.02, .25)); X1 = np.stack([np.ones_like(u), u, v], -1); ok = on & (w8 > .3)
            for c in range(3): q = np.log(np.maximum(G(a[..., c], .7), 1)) - np.log(np.maximum(G(L, .7), 1)); R = np.diag([0, 900., 900.]); k = np.linalg.lstsq(np.concatenate([X1[ok], R]), np.concatenate([q[ok], np.zeros(3)]), rcond=None)[0]; out[..., c] = np.where(half, lum * np.exp(X1 @ k), out[..., c])
        top = np.percentile(a.max(2)[inside], 97); m_ = out.max(2, keepdims=True); out *= np.where(m_ > top * .85, (top * .85 + top * .15 * (1 - np.exp(-(m_ - top * .85) / (top * .15)))) / m_, 1);      # (too bright: the whole colour eased down, never red alone, or it turns green)
        Image.fromarray(out.clip(0, 255).astype('uint8')).resize((w * 2, h * 2), Image.BICUBIC).save(f'{PUB}globe-{t}.webp', 'webp', quality=90, method=6)
        print(t, np.median(out[inside], 0).round(), flush=True)
    k = 3; Image.fromarray(np.dstack([np.full((h * k, w * k, 3), 255, 'uint8'), (mask(k) * 255).round().astype('uint8')]), 'RGBA').save(PUB + 'globe-front.png', optimize=True)
if __name__ == '__main__': 'light' not in sys.argv and world(); 'map' not in sys.argv and light()
