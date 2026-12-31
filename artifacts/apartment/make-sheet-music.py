#!/usr/bin/env python3
"""music/sheet-1.png, sheet-2.png: the two pages on the piano, "Careless Whisper" (Robb). Title and credit are the song's; the
NOTES ARE NOT: the score is under copyright, so this is made-up piano writing (fixed seed) in the same key and measure, there to look
like sheet music. finish.py lays them on the blank pages (FILL['music-s'])."""
import os, random
from PIL import Image, ImageDraw, ImageFont
H = os.path.dirname(os.path.abspath(__file__)); W, HH = 970, 1130; INK = (26, 22, 20)
F = lambda n, s: ImageFont.truetype(f'/System/Library/Fonts/{n}', s)
r = random.Random(84)
def page(no):
    im = Image.new('RGB', (W, HH), (246, 244, 238)); d = ImageDraw.Draw(im); L, R = 70, W - 60; mid = lambda y, t, f: d.text((W / 2, y), t, INK, f, anchor='mm')
    if no == 1:
        mid(82, 'Careless Whisper', F('Supplemental/Times New Roman Bold.ttf', 104)); mid(152, 'George Michael', F('Supplemental/Times New Roman Italic.ttf', 46))
        d.text((R, 192), 'Words and Music by George Michael and Andrew Ridgeley', INK, F('Supplemental/Times New Roman.ttf', 22), anchor='rm'); ys = [250, 470, 690, 910]
    else: ys = [70, 280, 490, 700, 910]
    g, sym = 11, F('Apple Symbols.ttf', 104)
    for n, y in enumerate(ys):
        for top in (y, y + 88):
            for i in range(5): d.line((L, top + i * g, R, top + i * g), INK, 2)
        d.line((L, y, L, y + 88 + 4 * g), INK, 4); d.line((L - 12, y, L - 12, y + 88 + 4 * g), INK, 7)
        d.text((L + 6, y + 2 * g), '\U0001D11E', INK, sym, anchor='lm'); d.text((L + 8, y + 88 + 1.6 * g), '\U0001D122', INK, F('Apple Symbols.ttf', 78), anchor='lm')
        for top in (y, y + 88): d.text((L + 62, top + 2 * g - 4), '♭', INK, F('Apple Symbols.ttf', 46), anchor='mm')
        x0 = L + (120 if n or no > 1 else 135); bars = 4; bw = (R - x0) / bars
        for b in range(bars):
            xb = x0 + b * bw; d.line((xb + bw - 1, y, xb + bw - 1, y + 88 + 4 * g), INK, 3); k = r.choice((4, 6, 8)); st = (bw - 34) / k; p = r.randrange(1, 7); pts = []
            for i in range(k):                                           # right hand: beamed quavers, or crotchets
                p = max(-1, min(9, p + r.choice((-2, -1, -1, 1, 1, 2)))); x = xb + 22 + i * st; yy = y + p * g / 2; pts.append((x, yy)); d.ellipse((x - 7, yy - 5, x + 7, yy + 5), INK)
            for i in range(0, k, 2 if k > 4 else 1):
                grp = pts[i:i + (2 if k > 4 else 1)]; t = min(q[1] for q in grp) - 34
                for x, yy in grp: d.line((x + 6, yy, x + 6, t), INK, 2)
                if len(grp) > 1: d.line((grp[0][0] + 5, t, grp[1][0] + 7, t), INK, 7)
            for i in range(2):                                           # left hand: chords
                x, q = xb + 26 + i * bw / 2, r.randrange(1, 5)
                for z in (0, 2, 4): yy = y + 88 + (q + z) * g / 2; d.ellipse((x - 7, yy - 5, x + 7, yy + 5), INK)
                d.line((x + 6, y + 88 + (q + 4) * g / 2, x + 6, y + 88 + q * g / 2 - 28), INK, 2)
            if n % 2 == 0 or b % 2: d.text((xb + 16, y - 24), r.choice(('Dm', 'Gm', 'B♭', 'Am')), INK, F('Supplemental/Arial Bold.ttf', 20), anchor='lm') if False else None
    return im
for n in (1, 2): page(n).save(f'{H}/music/sheet-{n}.png')
