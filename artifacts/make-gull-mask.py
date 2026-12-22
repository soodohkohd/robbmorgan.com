#!/usr/bin/python3
"""code/public/seagull/mask.png: where the dove may show (the open window right of the monitor), as a PICTURE.

The dove's layer was cut by an inline SVG <mask> (`mask: url(#gull-mask)`). Safari does not apply an SVG mask element
to HTML content: there the dove was not cut at all and flew and sat IN FRONT of the books, the mug, the window post
and the monitor (Robb, Dec 22 2026). A mask IMAGE works in every browser. Same shapes as the SVG had, scene px:
white = the dove may show; the monitor, the post (its measured edges), the book stack, the mug and the desk are cut.
Drawn at 2x and reduced, so the edges are smooth.
"""
import math, os
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
K = 2
im = Image.new('L', (1670 * K, 941 * K), 0)
d = ImageDraw.Draw(im)
P = lambda pts: [(x * K, y * K) for x, y in pts]
d.rectangle([570 * K, 0, 1085 * K, 122 * K], fill=255)                                            # the strip above the monitor
d.polygon(P([(1083, 0), (1386.5, 0), (1373.4, 507), (1140, 507), (1083, 502)]), fill=255)       # middle window, right of the monitor
d.polygon(P([(1429.3, 0), (1670, 0), (1670, 507), (1416.3, 507)]), fill=255)                   # right window
d.polygon(P([(1202, 438), (1461, 462), (1459, 520), (1127, 520), (1128, 479), (1134, 471)]), fill=0)   # book stack
a = math.radians(4.2)                                                                             # the mug's rim tilts
rim = [(1568 + 70 * math.cos(t) * math.cos(a) - 15 * math.sin(t) * math.sin(a), 491 + 70 * math.cos(t) * math.sin(a) + 15 * math.sin(t) * math.cos(a)) for t in [i * math.pi / 60 for i in range(120)]]
d.polygon(P(rim), fill=0)
d.polygon(P([(1498, 486), (1638, 496), (1638, 520), (1498, 520)]), fill=0)                       # mug body
im = im.resize((1670, 941), Image.LANCZOS)
out = Image.new('RGBA', im.size, (255, 255, 255, 0)); out.putalpha(im)
out.save(os.path.join(ROOT, 'code', 'public', 'seagull', 'mask.png'), optimize=True)
print('ok')
