#!/usr/bin/env python3
"""music/platinum-<1..8>.png: Robb's songs as framed PLATINUM RECORDS (Robb): the disc on dark felt with the cover as its label, the cover
itself, and an engraved plate with the title. Decoration only: no certification mark and no sales figure, because there is none.
finish.py lays them in the frames of the music room's west wall (FILL['music-w']). Run with ../../.venv-blender/bin/python."""
import os, re, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont
H = os.path.dirname(os.path.abspath(__file__)); A = H + '/../../code/public/audio/'; N = 1000
SONGS = re.findall(r"title: (?:'([^']*)'|\"([^\"]*)\"),.*?cover: '/audio/([^']*)'", open(H + '/../../code/src/app/sections/music/tracks.ts').read())
F = lambda s, b=0: ImageFont.truetype('/System/Library/Fonts/Supplemental/' + ('Georgia Bold.ttf' if b else 'Georgia.ttf'), s)
def square(im, s): k = min(im.size); x, y = (im.width - k) // 2, (im.height - k) // 2; return im.crop((x, y, x + k, y + k)).resize((s, s), Image.LANCZOS)
def disc(r, turn):
    s = r * 2; y, x = np.mgrid[:s, :s] - r + .5; d = np.hypot(x, y); a = np.arctan2(y, x) + turn
    # brushed metal under a window: two broad fans of light across the grooves, darker between
    l = 150 + 78 * np.clip(np.cos(2 * a - 1.1), 0, 1) ** 5 + 30 * np.clip(np.cos(2 * a + .9), 0, 1) ** 9 - 34 * np.clip(-np.cos(2 * a - 1.1), 0, 1) ** 2
    l += 7 * np.sin(d * 1.45) + 4 * np.random.default_rng(3).normal(0, 1, s * 2)[d.astype(int).clip(0, s)]            # the grooves
    for b in (.47, .60, .73, .86): l -= 34 * np.exp(-((d - b * r) / 2.4) ** 2)                                           # the gaps between tracks
    l += 40 * np.exp(-((d - r * .985) / 4) ** 2) - 30 * np.exp(-((d - r * .955) / 5) ** 2)
    rgb = np.dstack([l * .985, l, l * 1.025]).clip(0, 255).astype('uint8'); m = (np.clip(r - d, 0, 1) * 255).astype('uint8'); return Image.fromarray(rgb), Image.fromarray(m)
def shadow(im, box, blur, dx, dy, k, round_=False):
    m = Image.new('L', im.size); d = ImageDraw.Draw(m); b = (box[0] + dx, box[1] + dy, box[2] + dx, box[3] + dy); (d.ellipse if round_ else d.rectangle)(b, fill=round(255 * k)); im.paste((0, 0, 0), (0, 0), m.filter(ImageFilter.GaussianBlur(blur)))
def award(i, plan):
    t, c = (SONGS[i][0] or SONGS[i][1]), square(Image.open(A + SONGS[i][2]).convert('RGB'), 700)
    n = np.random.default_rng(i).normal(0, 3.2, (N, N, 1)); yy, xx = np.mgrid[:N, :N] / N; im = Image.fromarray((np.array([44, 43, 46.]) * (1.18 - .35 * yy - .1 * xx)[..., None] + n).clip(0, 255).astype('uint8')); d = ImageDraw.Draw(im)
    d.rectangle((26, 26, N - 27, N - 27), outline=(158, 158, 162), width=6)
    (cx, cy, r), (x, y, s), (px, py, pw, ph) = plan
    shadow(im, (cx - r, cy - r, cx + r, cy + r), 16, 10, 16, .75, True); D, m = disc(r, i * .13); im.paste(D, (cx - r, cy - r), m)
    q = round(r * .345); lab = c.resize((q * 2, q * 2), Image.LANCZOS); lm = Image.new('L', (q * 8, q * 8)); ImageDraw.Draw(lm).ellipse((0, 0, q * 8 - 1, q * 8 - 1), fill=255); im.paste(lab, (cx - q, cy - q), lm.resize((q * 2, q * 2), Image.LANCZOS)); d.ellipse((cx - q, cy - q, cx + q, cy + q), outline=(120, 120, 124), width=4); d.ellipse((cx - 9, cy - 9, cx + 9, cy + 9), fill=(24, 24, 26))
    shadow(im, (x, y, x + s, y + s), 14, 8, 14, .8); im.paste(c.resize((s, s), Image.LANCZOS), (x, y)); d.rectangle((x - 4, y - 4, x + s + 3, y + s + 3), outline=(196, 196, 200), width=5)
    shadow(im, (px, py, px + pw, py + ph), 9, 5, 8, .7); g = np.linspace(0, 1, pw)[None, :]; p = 188 + 34 * np.cos((g - .3) * 5) + np.random.default_rng(9).normal(0, 3, (ph, 1)); im.paste(Image.fromarray(np.dstack([np.broadcast_to(p, (ph, pw)) * k for k in (.985, 1, 1.02)]).clip(0, 255).astype('uint8')), (px, py)); d.rectangle((px, py, px + pw - 1, py + ph - 1), outline=(112, 112, 116), width=4)
    words, lines = t.split(), [t]; f = 74
    if len(words) > 2: h = (len(words) + 1) // 2; lines = [' '.join(words[:h]), ' '.join(words[h:])]
    while max(d.textlength(l, F(f, 1)) for l in lines) > pw - 44 or f * 1.12 * len(lines) + 44 > ph: f -= 2
    top = py + (ph - f * 1.1 * len(lines) - 34) / 2
    for l in lines: d.text((px + pw / 2, top + f / 2), l, (30, 28, 30), F(f, 1), anchor='mm'); top += f * 1.1
    d.text((px + pw / 2, top + 20), 'ROBB MORGAN', (52, 50, 54), F(29), anchor='mm'); return im
CLASSIC = ((500, 372, 312), (92, 640, 270), (400, 706, 510, 200))
OFFSET = ((372, 366, 308), (508, 402, 418), (78, 740, 392, 184))
if __name__ == '__main__':
    for i in range(8):
        if 'try' in sys.argv: award(i, CLASSIC).save(f'/tmp/pa-{i}.png'); award(i, OFFSET).save(f'/tmp/pb-{i}.png')
        else: award(i, OFFSET if 'offset' in sys.argv else CLASSIC).save(f'{H}/music/platinum-{i + 1}.png')
