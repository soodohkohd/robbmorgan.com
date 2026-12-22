#!/usr/bin/python3
"""The sailboat that crosses the ocean in the right windows (sailboat/).

Cuts the boat out of the CC0 photo in artifacts/sailboat/ (see SOURCES.md)
along a hand-traced outline and writes code/public/sailboat/sailboat.webp.
The photo's pixels are untouched: only the outline (slightly inset, soft)
and a fade at the waterline, which keeps a little of the photo's own bow
wave so the hull sits IN the water instead of ending on a cut line.

Run from the repo root:  /usr/bin/python3 artifacts/make-sailboat.py
"""
from PIL import Image, ImageChops, ImageDraw, ImageFilter

SRC = 'artifacts/sailboat/sailboat-source.jpg'
OUT = 'code/public/sailboat/sailboat.webp'
OUT_H = 320                     # px; drawn ~34 scene px tall, so plenty for 4K / retina

# The outline, px of the source (2177 x 2903), clockwise from the masthead.
OUTLINE = [
    (730, 0), (756, 0), (790, 200), (812, 300), (840, 350),          # mast top, head of the genoa
    (1600, 2490),                                                    # its clew (straight leech)
    (1680, 2560), (1745, 2545), (1748, 2600), (1705, 2650),          # forestay foot, pulpit, bow
    (1700, 2700), (1690, 2790), (1680, 2835),                        # stem down to the water
    (300, 2835), (286, 2765),                                        # waterline (faded, see WATER)
    (272, 2655), (243, 2640), (240, 2560), (265, 2555),              # stern, the fender
    (275, 2465), (330, 2400), (430, 2372), (520, 2362),              # bimini
    (520, 2335), (548, 2322), (548, 2200), (560, 2190),              # foot of the mainsail
    (586, 1800), (644, 1200), (686, 700), (724, 120),                # its leech, up to the masthead
]
# The waterline: fully there above the first row, gone by the second (the
# photo's foam along the hull lies between them), following the hull's sheer.
WATER = ((300, 2770, 2822), (1690, 2790, 2838))    # (x, solid above, gone below) at stern and bow
INSET = 3                       # px the outline is pulled in (keeps hill / sky pixels off the edge)
SOFT = 2.5                      # px of edge softening at source size


def main():
    im = Image.open(SRC).convert('RGB')
    a = Image.new('L', im.size, 0)
    ImageDraw.Draw(a).polygon(OUTLINE, fill=255)
    a = a.filter(ImageFilter.MinFilter(2 * INSET + 1)).filter(ImageFilter.GaussianBlur(SOFT))

    # fade at the waterline
    (x0, s0, g0), (x1, s1, g1) = WATER
    fade = Image.new('L', im.size, 255)
    px = fade.load()
    for x in range(im.width):
        k = min(1.0, max(0.0, (x - x0) / (x1 - x0)))
        solid, gone = s0 + (s1 - s0) * k, g0 + (g1 - g0) * k
        for y in range(int(solid), im.height):
            px[x, y] = max(0, round(255 * (1 - (y - solid) / (gone - solid))))
    a = ImageChops.multiply(a, fade)

    box = a.getbbox()
    rgba = im.convert('RGBA')
    rgba.putalpha(a)
    rgba = rgba.crop(box)
    w = round(rgba.width * OUT_H / rgba.height)
    rgba = rgba.resize((w, OUT_H), Image.LANCZOS)
    rgba.save(OUT, 'webp', quality=92, method=6)
    print(OUT, rgba.size, 'crop', box)
    # where things are, as fractions of the sprite (used by sailboat.ts)
    bw, bh = box[2] - box[0], box[3] - box[1]
    print('masthead x %.3f' % ((743 - box[0]) / bw), ' waterline y %.3f' % (((s0 + s1) / 2 + 20 - box[1]) / bh),
          ' stern x %.3f' % ((290 - box[0]) / bw), ' cabin (x %.3f, y %.3f)' % ((900 - box[0]) / bw, (2620 - box[1]) / bh))


if __name__ == '__main__':
    main()
