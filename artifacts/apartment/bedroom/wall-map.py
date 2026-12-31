#!/usr/bin/env python3
"""Robb's own world map over the bedroom's whole dresser wall (map-clean.png, from his photo: flatten-map.py, evened out further here), in the light
that lies on that wall; everything standing before it stays in front. Laid in by script, NEVER by the image model (the names). The wall runs from the
curtain to the corner; its last two feet are seen in the bed view, at its left edge.
build.py uses it; run by itself it makes map-clean.png anew."""
import os, sys, numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd
H = os.path.dirname(os.path.abspath(__file__)) + '/'; G = nd.gaussian_filter; yy, xx = np.mgrid[:1024, :1536]
X0, Y0, WW, HH = 110, -24, 1616, 909          # the map on the wall, in the dresser view's px (ceiling to baseboard, ending in the corner)
op = lambda f: np.asarray(Image.open(H + f).convert('RGB').resize((1536, 1024), Image.LANCZOS)).astype(float)
def clean():
    m = np.asarray(Image.open(H + 'map-flat.png').convert('RGB')).astype(float); h, w = m.shape[:2]; l = m @ [.3, .59, .11]
    land = ((l < 165) & (l > 45)).astype(float); q = lambda z: nd.zoom(nd.uniform_filter(z, 8), .125, order=0); n, d = q(l * land), q(land); f = G(n, 26) / np.maximum(G(d, 26), 1e-4); ref = np.average(f, weights=d + 1e-6); ok = np.clip(G(d, 20) / .25, 0, 1)
    k = 1 + ok * ((ref / np.maximum(f, 20)) ** .7 - 1); k = nd.zoom(G(k, 8), (h / k.shape[0], w / k.shape[1]), order=1); m = m * (1 + (k - 1) * nd.uniform_filter(np.clip((178 - l) / 40, 0, 1), 3))[..., None]; g = m @ [.3, .59, .11]
    Image.fromarray((g[..., None] + (m - g[..., None]) * .8).clip(0, 255).astype('uint8')).save(H + 'map-clean.png')
def poly(*pts, k=8):
    """A traced outline as a soft mask."""
    xs, ys = [p[0] for p in pts], [p[1] for p in pts]; x0, y0, x1, y1 = max(int(min(xs)) - 2, 0), max(int(min(ys)) - 2, 0), min(int(max(xs)) + 3, 1536), min(int(max(ys)) + 3, 1024)
    m = Image.new('L', ((x1 - x0) * k, (y1 - y0) * k)); ImageDraw.Draw(m).polygon([((x - x0) * k, (y - y0) * k) for x, y in pts], fill=255); z = np.zeros((1024, 1536)); z[y0:y1, x0:x1] = np.asarray(m.resize((x1 - x0, y1 - y0), Image.BOX)) / 255.; return z
def front(a):
    """What stands before the wall, 0..1. TRACED on the afternoon's picture (vase, both pots, bowl, trunks: a colour key left the old wall standing beside the
    vase and behind the pot's rim, Robb); only leaves and thin twigs by colour."""
    r = a + 1; rg, lum = r[..., 0] / r[..., 1], a @ [.3, .59, .11]
    vase = poly((544.4, 511.6), (546, 510.3), (550, 510.6), (558, 511.4), (568, 511.2), (580, 509.9), (584, 511), (585.8, 513.2), (584.3, 516), (580, 519), (576.6, 525), (574.6, 533), (573.9, 541), (574.1, 550), (575.6, 560), (579, 570.4), (584, 577.8), (590, 584.8), (596, 592.8), (600, 601), (602.4, 610), (603, 618), (602.3, 627), (600, 636), (595, 645),
                (590, 650), (584, 654), (572, 656.5), (558, 657.2), (546, 656), (537, 652), (531, 644), (527.8, 634), (526.4, 624), (526.2, 615), (527.2, 607), (530.2, 598), (535, 590.2), (541, 583.8), (547, 577.2), (551.2, 569), (553.2, 560), (554.2, 550), (554.5, 540), (553.7, 530), (551.2, 521.6), (547.8, 516.2))
    small = poly((1121.3, 581), (1125, 578.3), (1133, 577.6), (1143, 579), (1152, 578.2), (1160, 579), (1175, 580), (1184, 581), (1193, 581), (1200, 582.6), (1206.2, 585), (1206.4, 592), (1203, 597), (1201.4, 599), (1199, 620), (1196, 640), (1192, 652), (1186, 655.5), (1170, 656), (1150, 654), (1137, 650), (1132.6, 642), (1129, 620), (1125.2, 597), (1122, 592))
    bowl = poly((922.8, 632), (925, 629.8), (932, 627.8), (937, 624.4), (945, 621.9), (955, 621.4), (966, 621), (976, 623), (986, 624), (996, 625.4), (1006, 624.9), (1013, 624.4), (1019, 626.8), (1024, 630.2), (1025.4, 635), (1023, 645), (1000, 659), (945, 659), (928, 645))
    pot = poly((200, 745), (220, 742.4), (240, 740.8), (260, 739.6), (280, 739.2), (300, 739.6), (320, 741.2), (335, 743.8), (350, 747.4), (362, 751.4), (374, 757.2), (382, 763), (386.6, 768.6), (387.4, 773), (383.6, 778), (387.2, 784), (386.8, 790), (383, 796), (378, 803.5), (376.6, 815), (375, 840), (372, 852), (368, 870), (364, 881), (360, 894), (355, 906), (350, 919), (343, 935), (334, 949), (200, 949))
    wood = np.maximum.reduce([poly((254, 760), (252.5, 735), (248.5, 715), (243.6, 700), (236.8, 675), (229, 660), (220, 648), (220, 634), (229.6, 648), (240, 665), (247.4, 675), (254, 700), (260.5, 720), (267.4, 740), (270, 752), (274, 741), (282, 727), (287, 712), (293.6, 698), (301, 690), (311, 676), (322, 661), (331.5, 650), (338, 636), (341.6, 618), (346.2, 600), (347.4, 587), (345, 570), (340.6, 553), (335, 537),
                              (338.4, 536), (344, 553), (348.6, 570), (350.6, 587), (349.6, 603), (349, 620), (343, 640), (338, 654), (326, 668), (316, 684), (305, 697), (299, 706), (294, 722), (285, 739), (276, 752), (276, 760)), poly((309, 690), (322, 684), (334, 673), (346, 656), (358, 634), (363, 626), (365.4, 628), (356, 645), (347, 662), (336, 678), (323, 688.5), (311, 695))])
    leaf = np.clip((1.17 - rg) / .07, 0, 1); near = np.clip((rg - 1.0) / .03, 0, 1); twig = np.clip((nd.grey_closing(lum, size=(9, 9)) - lum - 9) / 9, 0, 1)
    zone = ((xx > 215) & (xx < 424) & (yy > 385) & (yy < 752)).astype(float); p = np.maximum(leaf, twig * (xx < 395)) * zone; lab, c = nd.label(nd.binary_dilation(p > .35, iterations=1)); big = np.isin(lab, 1 + np.flatnonzero(nd.sum(p > .35, lab, range(1, c + 1)) > 26)); plant = p * nd.binary_dilation(big, iterations=1)
    z2 = ((xx > 1130) & (xx < 1201) & (yy > 527) & (yy < 584)).astype(float); suc = np.maximum(leaf, np.clip((nd.grey_closing(lum, size=(15, 15)) - lum - 12) / 12, 0, 1)) * z2; lab, c = nd.label(suc > .35); suc = suc * nd.binary_dilation(np.isin(lab, 1 + np.flatnonzero(nd.sum(suc > .35, lab, range(1, c + 1)) > 12)), iterations=1)
    top = np.interp(xx, [445, 503, 1240, 1308], [687, 631, 631, 687], left=9999, right=9999); dresser = np.maximum(np.clip(yy - top + .5, 0, 1) * (yy < 696), np.clip(np.minimum(xx - 453, 1293.5 - xx) + .5, 0, 1) * (yy > 685))
    return np.maximum.reduce([vase, small, bowl, pot, wood, G(plant, .4), G(suc, .4), np.clip((222.5 - xx) / 1.5 + .5, 0, 1), dresser, np.clip(yy - 885 + .5, 0, 1)])
def printed(a, f, art, plain, on):
    """`art` as paper on the wall of picture a: lit as the wall is, where nothing (f) stands before it. The OLD WALL IS TAKEN OUT of every half-covered pixel as the
    paper goes in, so that no edge keeps its colour (a pale halo round every leaf)."""
    solid = nd.maximum_filter(f, 3); w = (solid < .04).astype(float) * on; fill = None
    for rad in (4, 9, 20, 45):                                          # (the wall's light behind things: from the nearest bare wall)
        d = G(w, rad); q = np.dstack([G(a[..., c] * w, rad) for c in range(3)]) / np.maximum(d, 1e-5)[..., None]; k = np.clip(d / .12, 0, 1)[..., None]
        fill, left = (q * k, 1 - k) if fill is None else (fill + q * k * left, left * (1 - k))
    fill = fill + q * left; fill = np.where((w > 0)[..., None], G(a, (1.2, 1.2, 0)), fill); p = art / 255 * (fill / plain) * (plain / plain.mean() * np.array([1, 1.02, 1.05])) * 188 * (plain.mean() / 127.)
    m = (on * (1 - f))[..., None]; keep = np.where((w > 0)[..., None], p, a + (p - np.minimum(fill, a / np.maximum(m, .02))) * m); return keep * (on > 0)[..., None] * np.minimum(on, 1)[..., None] + a * (1 - np.minimum(on, 1))[..., None]
if __name__ == '__main__': clean()
