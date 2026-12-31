#!/usr/bin/env python3
"""Robb's own world map over the bedroom's whole dresser wall (map-clean.png, from his photo: flatten-map.py, evened out further here), in the light
that lies on that wall; everything standing before it stays in front. Laid in by script, NEVER by the image model (the names). The wall runs from the
curtain to the corner; its last two feet are seen in the bed view, at its left edge.
build.py uses it; run by itself it makes map-clean.png anew."""
import os, sys, numpy as np
from PIL import Image
from scipy import ndimage as nd
H = os.path.dirname(os.path.abspath(__file__)) + '/'; G = nd.gaussian_filter; yy, xx = np.mgrid[:1024, :1536]
X0, Y0, WW, HH = 110, -24, 1616, 909          # the map on the wall, in the dresser view's px (ceiling to baseboard, ending in the corner)
op = lambda f: np.asarray(Image.open(H + f).convert('RGB').resize((1536, 1024), Image.LANCZOS)).astype(float)
def clean():
    m = np.asarray(Image.open(H + 'map-flat.png').convert('RGB')).astype(float); h, w = m.shape[:2]; l = m @ [.3, .59, .11]
    land = ((l < 165) & (l > 45)).astype(float); q = lambda z: nd.zoom(nd.uniform_filter(z, 8), .125, order=0); n, d = q(l * land), q(land); f = G(n, 26) / np.maximum(G(d, 26), 1e-4); ref = np.average(f, weights=d + 1e-6); ok = np.clip(G(d, 20) / .25, 0, 1)
    k = 1 + ok * ((ref / np.maximum(f, 20)) ** .7 - 1); k = nd.zoom(G(k, 8), (h / k.shape[0], w / k.shape[1]), order=1); m = m * (1 + (k - 1) * nd.uniform_filter(np.clip((178 - l) / 40, 0, 1), 3))[..., None]; g = m @ [.3, .59, .11]
    Image.fromarray((g[..., None] + (m - g[..., None]) * .8).clip(0, 255).astype('uint8')).save(H + 'map-clean.png')
def front(a):
    """What stands before the wall, 0..1 (shapes: measured on the afternoon's picture)."""
    r = a + 1; rg, gb, lum = r[..., 0] / r[..., 1], r[..., 1] / r[..., 2], a @ [.3, .59, .11]; smooth = nd.median_filter(lum, size=31)
    leaf = np.clip((1.13 - rg) / .09, 0, 1); stem = np.clip((smooth - lum - 14) / 16, 0, 1) * (np.abs(lum - G(lum, 5)) > 5); p = nd.grey_closing(np.maximum(leaf, stem) * (xx < 450) * (yy > 360) * (yy < 760), size=(3, 3))
    lab, c = nd.label(p > .3); big = np.isin(lab, 1 + np.flatnonzero(nd.sum(p > .3, lab, range(1, c + 1)) > 30)); plant = G(p * nd.binary_dilation(big, iterations=2), .5)
    def thing(x0, x1, y0, y1, mirror=False):
        w = lambda z: np.median(z[y0:y1, x0 - 14:x0]); q = (np.maximum(np.abs(rg - w(rg)) / .05, np.abs(gb - w(gb)) / .07) > 1) & (xx > x0) & (xx < x1) & (yy > y0) & (yy < y1)
        q = nd.binary_fill_holes(nd.binary_closing(q, iterations=3)); lab, c = nd.label(q); q = lab == 1 + np.argmax(nd.sum(q, lab, range(1, c + 1))); q = nd.binary_opening(q, iterations=1)
        if mirror:                                   # turned on a wheel: as wide to the right of its axis as to the left
            rows = np.flatnonzero(q.any(1)); L = np.array([np.flatnonzero(q[y])[0] for y in rows]); R = np.array([np.flatnonzero(q[y])[-1] for y in rows]); mid = np.median((L + R)[len(rows) // 2:]) / 2; half = nd.gaussian_filter1d(nd.median_filter(np.maximum(mid - L, R - mid), 9), 1.5); z = np.zeros(q.shape)
            for y, k in zip(rows, half): z[y] = np.clip(k + .5 - np.abs(xx[0] - mid), 0, 1)
            return np.where(yy < rows[0] + 14, G(q.astype(float), .7), z)
        return G(q.astype(float), .7)
    bowl = (gb > np.median(gb[560:610, 900:1040]) + .13) & (xx > 918) & (xx < 1032) & (yy > 614) & (yy < 640); bowl = G((np.maximum.accumulate(nd.binary_opening(bowl), 0) & (yy < 640)).astype(float), .6)
    top = np.interp(xx, [445, 503, 1240, 1308], [687, 631, 631, 687], left=9999, right=9999); dresser = np.maximum(np.clip(yy - top + .5, 0, 1) * (yy < 696), np.clip(np.minimum(xx - 453, 1293.5 - xx) + .5, 0, 1) * (yy > 685))
    pot = G(((((xx - 262) / 125.) ** 2 + ((yy - 745) / 26.) ** 2 < 1) | ((np.abs(xx - 262) < np.interp(yy, [745, 790, 960], [125, 114, 80])) & (yy > 745))).astype(float), .7)
    return np.maximum.reduce([plant, thing(505, 615, 500, 662, True), thing(1108, 1222, 520, 662), bowl, np.clip((222.5 - xx) / 1.5 + .5, 0, 1), dresser, pot, np.clip(yy - 885 + .5, 0, 1)])
def printed(a, f, art, plain, on):
    """`art` as paper on the wall of picture a: lit as the wall is, where nothing (f) stands before it."""
    w = (f < .04).astype(float) * on; fill = np.dstack([G(a[..., c] * w, 6) / np.maximum(G(w, 6), 1e-3) for c in range(3)]); fill = np.where((w > 0)[..., None], G(a, (1.2, 1.2, 0)), fill)
    p = art / 255 * (fill / plain) * (plain / plain.mean() * np.array([1, 1.02, 1.05])) * 188 * (plain.mean() / 127.); m = (on * (1 - f))[..., None]; return a * (1 - m) + p * m
if __name__ == '__main__': clean()
