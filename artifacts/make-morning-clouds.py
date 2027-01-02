#!/usr/bin/python3
"""The morning sky's clouds: artifacts/working/sky/cloud-w-<n>.png (Robb's brief, Dec 21 2026, from a reference picture
he showed: thin WISPS high up, small soft PUFFS low over the horizon).

 0-7  wisps (cirrus): made here. A wisp is soft and has no outline to get wrong, which is why these can be made in
      code where solid clouds could not: streaked noise drawn out sideways, combed along a gentle curve, thin and
      see-through, feathered away at both ends.
 8-10 puffs: the picture's OWN small mid-day clouds (sky/cloud-a-0, -3, -5, cut from artifacts/background-afternoon.png
      by make-scene-clouds.py), lightened to the pale morning.
 11   the morning picture's own long soft bank (sky/cloud-m-0).
 12-15 tufts: the other kind of wispy, ragged feathery patches (made here, see tuft()).
No outside photo is used: the reference was for the look only.
usage: make-morning-clouds.py [--preview FILE]
"""
import os, sys
import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SKY = os.path.join(ROOT, 'artifacts', 'working', 'sky')   # (the page uses ONLY cloud-w, -we and -wy 8, 9, 10: copy those nine to code/public/sky/)

def noise(rng, h, w, cy, cx):
    g = rng.random((h // cy + 3, w // cx + 3))
    yy, xx = np.mgrid[0:h, 0:w]
    fy, fx = yy / cy, xx / cx; y0, x0 = fy.astype(int), fx.astype(int); ty, tx = fy - y0, fx - x0
    ty, tx = ty * ty * (3 - 2 * ty), tx * tx * (3 - 2 * tx)
    return (g[y0, x0] * (1 - tx) + g[y0, x0 + 1] * tx) * (1 - ty) + (g[y0 + 1, x0] * (1 - tx) + g[y0 + 1, x0 + 1] * tx) * ty

def wisp(seed, w=840, h=200):
    """WISPY, as in Robb's second reference (Dec 21): not a streak but a faint, wide VEIL: a soft irregular patch of
    haze, brushed with fine fibres that all lie one way (a slight slant, straight: nothing waves), thin enough to see
    the sky through, its edges melting away. Rendered at twice the size and blurred."""
    from PIL import ImageFilter
    rng = np.random.default_rng(seed)
    yy, xx = np.mgrid[0:h, 0:w].astype(float)
    ang = np.radians(rng.uniform(-1.5, 1.5)); ca, sa = np.cos(ang), np.sin(ang)   # (HORIZONTAL, Robb: at -5..-16 deg they pointed down at an angle)
    u = (xx - w / 2) * ca + (yy - h / 2) * sa + w          # along the fibres
    v = -(xx - w / 2) * sa + (yy - h / 2) * ca + h         # across them
    def nz(cu, cv):
        g = rng.random((int(2 * h / cv) + 4, int(2 * w / cu) + 4))
        fu, fv = u / cu, v / cv; u0, v0 = fu.astype(int), fv.astype(int); tu, tv = fu - u0, fv - v0
        tu, tv = tu * tu * (3 - 2 * tu), tv * tv * (3 - 2 * tv)
        return (g[v0, u0] * (1 - tu) + g[v0, u0 + 1] * tu) * (1 - tv) + (g[v0 + 1, u0] * (1 - tu) + g[v0 + 1, u0 + 1] * tu) * tv
    fibres = 0.45 * nz(260, 9) + 0.35 * nz(150, 4.5) + 0.2 * nz(90, 2.5)          # long, fine, all one way
    patch = 0.6 * nz(300, 70) + 0.4 * nz(140, 34)                                 # where the veil is thicker and thinner
    ell = np.clip(1 - ((xx - w / 2) / (w * 0.47)) ** 2 - ((yy - h / 2) / (h * 0.42)) ** 2, 0, 1) ** 1.7     # (a long soft fall-off: at 0.8 the oval's own outline showed)
    a = np.clip((patch - 0.3) / 0.4, 0, 1) * ell * (0.35 + 0.65 * np.clip((fibres - 0.32) / 0.4, 0, 1))
    al = Image.fromarray((255 * 0.7 * np.clip(a * 2.2, 0, 1)).astype(np.uint8)).filter(ImageFilter.GaussianBlur(2.6))
    im = Image.merge('RGBA', [Image.new('L', (w, h), 255)] * 3 + [al])
    return im.resize((w // 2, h // 2), Image.LANCZOS)

def tuft(seed, w=640, h=300):
    """The other kind of wispy (Robb's third reference): an irregular, feathery TUFT. A ragged patch of thin cloud with
    torn, fibrous edges, denser in places and fraying out to nothing: fractal noise pulled about by a second noise
    (so its shape is never a blob or an oval), thin and see-through, softened."""
    from PIL import ImageFilter
    rng = np.random.default_rng(seed)
    yy, xx = np.mgrid[0:h, 0:w].astype(float)
    def nz(x, y, cx, cy):
        g = rng.random((int(3 * h / cy) + 6, int(3 * w / cx) + 6))
        fx, fy = x / cx + 2, y / cy + 2; x0, y0 = fx.astype(int), fy.astype(int); tx, ty = fx - x0, fy - y0
        tx, ty = tx * tx * (3 - 2 * tx), ty * ty * (3 - 2 * ty)
        return (g[y0, x0] * (1 - tx) + g[y0, x0 + 1] * tx) * (1 - ty) + (g[y0 + 1, x0] * (1 - tx) + g[y0 + 1, x0 + 1] * tx) * ty
    wx = xx + 60 * (nz(xx, yy, 90, 50) - 0.5) + 16 * (nz(xx, yy, 30, 18) - 0.5); wy = yy + 22 * (nz(xx, yy, 80, 44) - 0.5) + 7 * (nz(xx, yy, 28, 16) - 0.5)   # pulled about, hard: torn edges
    body = 0.4 * nz(wx, wy, 110, 46) + 0.28 * nz(wx, wy, 52, 22) + 0.2 * nz(wx, wy, 24, 10) + 0.12 * nz(wx, wy, 11, 5)
    fibre = 0.6 * nz(wx, wy, 60, 5) + 0.4 * nz(wx, wy, 30, 2.6)                                        # fine, lying mostly level
    ell = np.clip(1 - ((xx - w / 2) / (w * 0.48)) ** 2 - ((yy - h / 2) / (h * 0.45)) ** 2, 0, 1) ** 1.3
    # (THIN: a long gentle ramp, so most of a tuft is half see-through and only its heart is white; a short ramp made solid lumps)
    a = np.clip((body * (0.55 + 0.9 * ell) - 0.46) / 0.62, 0, 1) ** 1.4 * (0.4 + 0.6 * np.clip((fibre - 0.25) / 0.45, 0, 1)) * np.clip(ell * 3, 0, 1)
    al = Image.fromarray((255 * 0.7 * np.clip(a * 2.2, 0, 1)).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.8))
    im = Image.merge('RGBA', [Image.new('L', (w, h), 255)] * 3 + [al])
    return im.resize((w // 2, h // 2), Image.LANCZOS)

def main():
    sizes = []
    # (short, and somewhat long: never the full-width streaks of the first try. Robb)
    # (eight different ones, short to somewhat long: variation. Robb)
    for i, (wd, ht) in enumerate(((380, 170), (420, 190), (480, 210), (540, 230), (600, 240), (680, 260), (740, 250), (820, 300))):
        im = wisp(40 + 7 * i, wd, ht); im.save(os.path.join(SKY, f'cloud-w-{i}.png'), optimize=True); sizes.append(list(im.size))
    for n, src in ((8, 'cloud-a-0'), (9, 'cloud-a-3'), (10, 'cloud-a-5'), (11, 'cloud-m-0')):
        im = Image.open(os.path.join(SKY, src + '.png')).convert('RGBA'); a = np.asarray(im).astype(float)
        if src.startswith('cloud-a'):
            a[..., :3] = 255 - (255 - a[..., :3]) * 0.6           # (shading kept but lighter: at full depth one cloud's blue-grey underside showed as a dark patch on the pale morning sky)
        # (MORE DEFINED, Robb's lower-level reference: a firmer edge. The soft outer haze of each cut-out is drawn in, so
        #  the cloud ends where it ends instead of melting away over several px.)
        al = np.clip((a[..., 3] / 255 - 0.22) / 0.5, 0, 1); a[..., 3] = 255 * al * al * (3 - 2 * al)
        # NO BLUE IN A CLOUD (Robb, Dec 21: a low cloud showed darker blue patches). The cut-outs carry some of the deep
        # mid-day sky in their thin parts and undersides, and firming the edge (above) made those pixels solid. So: a
        # pixel that is blue or dark is not cloud at all (alpha by how white it is), and what is left is held to a pale,
        # near-white floor, so a cloud's shading can only ever be a soft light grey-white, never blue.
        rgb = a[..., :3]; lum = rgb @ np.array([0.3, 0.59, 0.11]); blue = rgb[..., 2] - rgb[..., 0]
        white = np.clip((lum - 205) / 30, 0, 1) * np.clip((34 - blue) / 16, 0, 1)
        a[..., 3] *= white
        a[..., :3] = np.maximum(rgb, np.array([232.0, 236, 242]))
        Image.fromarray(a.clip(0, 255).astype(np.uint8), 'RGBA').save(os.path.join(SKY, f'cloud-w-{n}.png'), optimize=True)
        sizes.append([round(im.width / (3 if src == 'cloud-a-5x' else 1)), im.height])
    # 12-15: tufts
    # (SMALL pieces: a big tuft crossing the sky as one thing looked fake, Robb. What was one cloud is now several small
    #  ones, each travelling and re-shaping on its own: see the tuft deck in sky-sprites.ts)
    for i, (wd, ht) in enumerate(((200, 110), (250, 130), (300, 140), (350, 160))):
        im = tuft(90 + 11 * i, wd, ht); im.save(os.path.join(SKY, f'cloud-w-{12 + i}.png'), optimize=True); sizes.append(list(im.size))
    # EVENING (Robb, Dec 21: the morning's shapes in the evening's colouring: ORANGE AND DARKER, turning YELLOWER toward
    # the right, where the sun is). Two sets of the same sixteen shapes, cross-faded by where a cloud is (sky-sprites
    # `toward`): cloud-we (left: deep orange where the low sun catches it, dusky brown-violet where it does not) and
    # cloud-wy (right: bright yellow-gold, its shade a warm amber). The sun is low, so a cloud is lit from BELOW:
    # its underside glows and its top is the dark part. No white, no blue.
    for tag, dark, lit in (('we', (112.0, 72, 74), (244.0, 138, 58)), ('wy', (196.0, 132, 70), (255.0, 214, 104))):
        for n in range(16):
            a = np.asarray(Image.open(os.path.join(SKY, f'cloud-w-{n}.png')).convert('RGBA')).astype(float)
            hh = a.shape[0]
            if 8 <= n <= 11:      # puffs: by their own shading (bright = lit)
                t = np.clip(((a[..., :3] @ np.array([0.3, 0.59, 0.11])) - 232) / 23, 0, 1)
                t = 0.35 + 0.65 * t
            else:                 # wisps and tufts: dark along the top, glowing underneath, and the densest parts brightest
                yy = np.arange(hh)[:, None] / max(hh - 1, 1)
                t = np.clip(0.25 + 0.75 * yy, 0, 1) * (0.55 + 0.45 * np.clip(a[..., 3] / 150, 0, 1))
            t = t[..., None]
            a[..., :3] = np.array(dark) * (1 - t) + np.array(lit) * t
            if not 8 <= n <= 11: a[..., 3] = np.clip(a[..., 3] * 1.7, 0, 255)      # a little more body: dark cloud on a bright sky reads thinner than white on blue
            Image.fromarray(a.clip(0, 255).astype(np.uint8), 'RGBA').save(os.path.join(SKY, f'cloud-{tag}-{n}.png'), optimize=True)
    print(sizes)
    if '--preview' in sys.argv:
        g = np.linspace(0, 1, 420)[:, None, None]
        bg = Image.fromarray(np.broadcast_to(np.array([138.0, 178, 226]) * (1 - g) + np.array([222.0, 230, 240]) * g, (420, 900, 3)).astype(np.uint8))
        y = 5
        for i in range(8):
            im = Image.open(os.path.join(SKY, f'cloud-w-{i}.png')); bg.paste(im, (10 + (i % 4) * 222, y + (i // 4) * 130), im)
        x = 20
        for i in range(8, 12):
            im = Image.open(os.path.join(SKY, f'cloud-w-{i}.png')); bg.paste(im, (x, 300), im); x += im.width + 20
        tb = Image.fromarray(np.broadcast_to(np.array([138.0, 178, 226]) * (1 - g[:200]) + np.array([200.0, 216, 238]) * g[:200], (200, 900, 3)).astype(np.uint8)); x = 5
        for i in range(12, 16):
            im = Image.open(os.path.join(SKY, f'cloud-w-{i}.png')); tb.paste(im, (x, 20), im); x += im.width + 8
        tb.save(sys.argv[sys.argv.index('--preview') + 1].replace('.png', '-tufts.png'))
        bg.save(sys.argv[sys.argv.index('--preview') + 1])

if __name__ == '__main__':
    main()
