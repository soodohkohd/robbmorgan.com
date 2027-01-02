#!/usr/bin/python3
"""The mid-day sky's two DISTANT clouds: artifacts/working/sky/cloud-a-6.png (left window) and cloud-a-7.png (right).

Source: artifacts/sky/midday-distant-clouds-source.png, the picture of the desk scene Robb made with distant
cumulus in it and told me to use (Dec 21 2026; "use those"). Clouds built in code, as surfaces and then as lit
volumes, all read as cartoons and were rejected; no stock photo is used.
Each cloud is cut from its box by how blue a pixel is (see the code), bright pixels only (so the hills and
palms in front drop out); insides closed to solid; the
sky's share taken out of the soft rim. Its warm evening-ish light is taken to mid-day white (pale blue-white in
the shade, per Robb: white, no greys or browns). Sides that the curtain / frame / picture edge cut are faded.
usage: make-distant-cloud-cutouts.py [--preview FILE]
"""
import os, sys
import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
# name, box in the source (x0, y0, x1, y1), fades (l, t, r, b) px
CUTS = [('cloud-a-6', 'midday-distant-clouds-source.png', (238, 26, 394, 150), (10, 4, 22, 26)),
        # (the right side's: from the snippet of another of his pictures that Robb sent for it, 356 x 67 px)
        ('cloud-a-7', 'midday-distant-cloud-right-source.png', (207, 2, 356, 62), (18, 3, 14, 17)),
        # (the LEFT window's: from the picture Robb sent for it, "use this instead, in the same style", 652 x 156 px. Its
        #  tall end is on the left, it runs down to the right, and the picture's bottom edge cuts it: that goes behind the hills.)
        ('cloud-a-8', 'midday-distant-cloud-left-source.png', (0, 28, 470, 156), (10, 4, 44, 3))]

def blur(a, sg):
    r = int(sg * 3) + 1; k = np.exp(-0.5 * (np.arange(-r, r + 1) / sg) ** 2); k /= k.sum()
    f = lambda v: np.convolve(np.pad(v, r, mode='edge'), k, mode='valid')
    return np.apply_along_axis(f, 1, np.apply_along_axis(f, 0, a))

def main():
    lw = np.array([0.3, 0.59, 0.11]); sm = lambda v: (lambda t: t * t * (3 - 2 * t))(np.clip(v, 0, 1))
    prev = []
    for name, src, (x0, y0, x1, y1), (fl, ft, fr, fb) in CUTS:
        full = np.asarray(Image.open(os.path.join(ROOT, 'artifacts', 'sky', src)).convert('RGB')).astype(float)
        C = full[y0:y1, x0:x1]; h, w = C.shape[:2]
        # sky or cloud by how much bluer than red a pixel is: the sky is strongly so (B - R ~ 75-120), the cloud barely,
        # lit (cream) or shaded (blue-grey) alike (B - R < 50). (By distance from an estimated sky colour the shaded
        # bodies, as blue as pale sky, fell out as holes.) Hills and palms in front are dark: dropped by brightness.
        br = C[..., 2] - C[..., 0]; lum = C @ lw
        cov = (np.clip((120 - br) / 40, 0, 1) * np.clip((lum - 120) / 25, 0, 1)) if name == 'cloud-a-8' else np.clip((56 - br) / 22, 0, 1) * np.clip((lum - 150) / 20, 0, 1)   # (a-8's sky is a far deeper blue, B - R ~190, so its grey-blue shaded parts can be kept)
        _old = None   # (tighter: the pale hazy sky on the right came along as a slab)
        skyc = C[br > 80].mean(0) if (br > 80).sum() > 20 else np.array([120.0, 172, 222])
        B = np.broadcast_to(skyc, C.shape)
        a = blur(np.maximum(cov, np.clip((blur(cov, 2.5) - 0.4) / 0.3, 0, 1)), 0.7)
        a0 = np.clip(a, 0.15, 1)[..., None]
        col = np.clip((C - B * (1 - a0)) / a0, C, 255)
        L = (col @ lw)[..., None] / 255
        # (Robb: the shading stays as deep as the picture has it, full detail, but where it was grey it is a SOFT SKY
        #  BLUE: white on the lit parts, running to the sky's own blue in the deepest shade. Flattening the shade
        #  to get rid of the grey lost the cloud's form: rejected)
        t = np.clip((1 - np.clip((L - 0.25) / 0.75, 0, 1)) / 0.62, 0, 1) ** 0.9
        col = np.array([255.0, 255, 255]) * (1 - t) + np.array([186.0, 212, 244]) * t   # (the sky's blue, half-way to white: at the sky's full blue the shaded body vanished into the sky and only the rims were left)
        yy, xx = np.mgrid[0:h, 0:w].astype(float)
        a = a * sm(xx / fl) * sm((w - 1 - xx) / fr) * sm(yy / ft) * sm((h - 1 - yy) / fb)
        if name == 'cloud-a-6':
            # This picture is cut into round parts that turn and swell (sky-sprites.ts), so it must hold NOTHING but
            # rounded masses of solid cloud. Every straight cut I made in it earlier (a slanted fade on the tail, a
            # vertical trim beside the tower, two rectangles) left a straight edge, and on a turning part each one
            # showed as a pale fin or a V beside the cloud (Robb circled it five times). None of them is left. Now:
            #  1. only what is properly cloud (no haze, no faint fan);
            #  2. thin pieces go (arms, slivers, specks): an OPENING, i.e. only what lies within 3.5 px of cloud that
            #     is at least ~7 px thick is kept, so the outline that remains is the cloud's own round one;
            #  3. the right end is a round lump (a circle, the only shape imposed).
            a = sm((a - 0.42) / 0.4)
            core = (blur(a, 2.6) > 0.72).astype(float)
            a = a * sm((blur(core, 2.6) - 0.06) / 0.2)
            a = np.where(xx > 80, a * sm((27 - np.hypot(xx - 78, (yy - 84) * 1.1)) / 5), a)
            #  4. small loose blobs go too (a dot, a scrap): only pieces of at least 400 px stay
            solid = a > 0.3; seen = np.zeros(solid.shape, bool)
            for sy, sx in zip(*np.nonzero(solid)):
                if seen[sy, sx]: continue
                st, comp = [(sy, sx)], []; seen[sy, sx] = True
                while st:
                    cy, cx = st.pop(); comp.append((cy, cx))
                    for ny, nx in ((cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1)):
                        if 0 <= ny < h and 0 <= nx < w and solid[ny, nx] and not seen[ny, nx]: seen[ny, nx] = True; st.append((ny, nx))
                if len(comp) < 400:
                    for cy, cx in comp: a[max(0, cy - 3):cy + 4, max(0, cx - 3):cx + 4] = 0
            a = blur(a, 0.8)
        if name == 'cloud-a-8':
            # (tidied: the small hole in its body filled, and the loose specks beside it dropped: pieces under 150 px)
            a = np.maximum(a, sm((blur(a, 3.5) - 0.55) / 0.2) * sm((xx - 8) / 10))
            solid = a > 0.3; seen = np.zeros(solid.shape, bool)
            for sy, sx in zip(*np.nonzero(solid)):
                if seen[sy, sx]: continue
                st, comp = [(sy, sx)], []; seen[sy, sx] = True
                while st:
                    cy, cx = st.pop(); comp.append((cy, cx))
                    for ny, nx in ((cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1)):
                        if 0 <= ny < h and 0 <= nx < w and solid[ny, nx] and not seen[ny, nx]: seen[ny, nx] = True; st.append((ny, nx))
                if len(comp) < 150:
                    for cy, cx in comp: a[max(0, cy - 3):cy + 4, max(0, cx - 3):cx + 4] = 0
        im = Image.fromarray(np.dstack([col, a * 255]).clip(0, 255).astype(np.uint8), 'RGBA').resize((w * 3, h * 3), Image.LANCZOS)
        im.save(os.path.join(ROOT, 'artifacts', 'working', 'sky', name + '.png'), optimize=True)
        if name == 'cloud-a-8':
            # ... and its DEPTH FIELD, sky/cloud-a-8-field.png: how deep inside the cloud a pixel is (0 outside, ~0.5 at the
            # outline, 1 well inside), from a wide blur of its alpha. The moving mid-day bank (sky-sprites.ts, BANK) eats
            # into the cloud's outline with it: where a slowly changing noise is low, everything shallower than a
            # threshold dissolves; where it is high, the cloud stands whole. That is its morphing.
            from PIL import ImageFilter
            fld = im.split()[3].filter(ImageFilter.GaussianBlur(28)).resize((im.width // 2, im.height // 2), Image.LANCZOS)
            fld.save(os.path.join(ROOT, 'artifacts', 'working', 'sky', 'cloud-a-8-field.png'), optimize=True)
        print(name, [w, h])
        g = np.linspace(0, 1, 380)[:, None, None]
        bg = Image.fromarray(np.broadcast_to(np.array([128.0, 176, 230]) * (1 - g) + np.array([198.0, 216, 236]) * g, (380, 540, 3)).astype(np.uint8))
        bg = bg.crop((0, 0, 540, 380)); bg.paste(im, (0, 0), im); prev.append(np.asarray(bg))
    if '--preview' in sys.argv: Image.fromarray(np.hstack(prev)).save(sys.argv[sys.argv.index('--preview') + 1])

if __name__ == '__main__':
    main()
