"""ONE SHAPE AT EVERY HOUR (Robb: "don't move shit around from hour to hour. or resize shit"). Each hour's picture of a room is a painting of its own,
and in them things stood 2 to 8 px from where they stand at other hours. Here an hour's picture is measured against the room's reference picture, tile by
tile, by its EDGES (their direction and place, not how bright they are), and laid back over it; nothing is repainted. THINGS MOVE AS RIGID PIECES
(PIECES: frames, doors, furniture; each may shift and be a touch larger or smaller, never bend); the rest follows a very gentle field, and the bare wall
between takes up the difference. (A free field, tile by tile, gave better numbers and wavy picture frames.)
  fit(a, ref, keep=None, see=None)     a: the hour's picture, ref: the reference. keep: 0..1, how much each place may move. see: 0..1, what to measure by.
The reference is the afternoon's (the hotspots, outlines and masks were drawn on it); the kitchen's wall view: the morning's (make-kitchen.py)."""
import numpy as np
from scipy import ndimage as nd
REF = {'living-e': 'morning'}; ref = lambda v: REF.get(v, 'afternoon')
yy, xx = np.mgrid[:1024, :1536].astype('float32')
def edges(a, see):
    l = np.log(a @ np.array([.3, .59, .11]) + 8); l = nd.gaussian_filter(l, .8); z = nd.sobel(l, 1) + 1j * nd.sobel(l, 0)
    if see is not None: z = z * see
    m = np.abs(z); return z / (m + .35 * nd.gaussian_filter(m, 20) + .04) * np.minimum(m / .06, 1)      # (a faint edge counts as well as a strong one; noise does not)
PIECES = {      # x0, y0, x1, y1 in the picture (1536 x 1024); the larger first, what stands before it after
    'living-s': [(138, 132, 497, 900), (780, 125, 1145, 900), (205, 180, 460, 775), (820, 185, 1090, 750), (528, 230, 752, 531), (1157, 227, 1397, 537), (1249, 568, 1536, 1024)],
    'living-n': [(43, 528, 498, 944), (545, 195, 834, 809), (307, 269, 498, 518), (915, 290, 1195, 496), (1017, 603, 1508, 944), (1109, 566, 1207, 753), (917, 611, 1177, 944), (1192, 515, 1262, 653), (1140, 0, 1322, 325), (1218, 770, 1536, 1024)],
    'living-e': [(0, 694, 1474, 1024), (768, 347, 897, 651), (338, 123, 445, 350), (500, 123, 608, 350), (657, 123, 768, 350), (998, 316, 1059, 663), (1075, 304, 1124, 700), (1154, 246, 1253, 755), (37, 626, 147, 740)],
    'living-w': [(268, 508, 1400, 745), (0, 630, 210, 1024), (276, 675, 400, 785), (534, 652, 628, 790), (1004, 580, 1452, 865), (395, 0, 430, 950), (1320, 0, 1366, 950)],
    'office-n': [(261, 368, 660, 890), (647, 89, 1071, 402), (1123, 36, 1536, 770), (1160, 86, 1418, 600), (650, 680, 780, 800), (816, 675, 946, 797), (951, 583, 1038, 775)],
    'office-e': [(297, 0, 1302, 775), (0, 24, 255, 812), (884, 393, 1422, 1008), (1418, 790, 1536, 1024)],
    'office-s': [(0, 740, 1007, 1024), (375, 74, 731, 322), (807, 74, 1154, 322), (602, 362, 915, 626), (126, 617, 276, 826), (405, 681, 571, 823), (645, 727, 774, 872), (792, 556, 921, 817)],
    'bed-n': [(445, 628, 1308, 1010), (500, 500, 620, 665), (1105, 520, 1225, 665), (922, 612, 1035, 645), (60, 360, 420, 720), (130, 712, 400, 1010)],
    'bed-e': [(118, 170, 394, 840), (1142, 170, 1418, 840), (582, 180, 955, 402), (270, 560, 1260, 960), (515, 460, 1020, 720), (395, 510, 515, 800), (1015, 510, 1140, 800), (640, 625, 895, 725)],
    'bed-s': [(5, 100, 400, 950), (350, 130, 685, 950), (878, 160, 1172, 540), (855, 560, 1175, 1010)],
    'bed-w': [(270, 775, 1330, 830), (270, 180, 1330, 200), (500, 195, 548, 775), (968, 195, 1020, 775)],
    'kitchen-n': [(605, 635, 1536, 1024), (0, 805, 382, 1024), (742, 125, 1145, 426), (1387, 130, 1536, 365), (1480, 505, 1536, 665)],
    'kitchen-e': [(0, 650, 1480, 1024), (0, 133, 1280, 365), (1235, 10, 1536, 1024), (785, 645, 1272, 1024), (20, 508, 225, 675), (360, 432, 460, 665), (870, 510, 1020, 690), (565, 650, 750, 708), (255, 38, 345, 135), (582, 48, 802, 136), (180, 172, 250, 333), (425, 182, 542, 333), (826, 295, 1108, 334)],
    'kitchen-s': [(0, 0, 312, 960), (505, 130, 966, 470), (1278, 228, 1536, 720), (1054, 718, 1536, 1024), (1325, 0, 1536, 128)],
    'kitchen-w': [(0, 712, 1536, 1024), (262, 585, 862, 712), (148, 270, 277, 700), (15, 304, 140, 502), (280, 347, 337, 486), (1160, 270, 1336, 508), (428, 295, 915, 590), (885, 572, 1245, 714), (1040, 498, 1094, 600), (1145, 576, 1362, 714), (845, 480, 1006, 600), (462, 678, 785, 874), (408, 0, 803, 146), (986, 0, 1384, 148), (0, 0, 249, 146), (318, 486, 440, 595), (1005, 350, 1048, 490)],
    'music-n': [(0, 0, 362, 1024), (362, 46, 780, 1024), (387, 110, 737, 1024), (881, 55, 1060, 584), (1099, 64, 1271, 578), (939, 810, 1259, 1024), (1342, 792, 1536, 1024)],
    'music-e': [(0, 897, 1536, 1024), (433, 95, 1081, 498), (0, 454, 365, 897), (1234, 448, 1536, 897), (580, 672, 930, 897), (936, 706, 1230, 897), (368, 592, 556, 854)],
    'music-s': [(330, 490, 1195, 1024), (448, 90, 1090, 455), (479, 104, 662, 452), (683, 104, 868, 452), (888, 104, 1071, 452), (70, 380, 430, 1024), (485, 365, 545, 505), (975, 350, 1080, 505)],
    'music-w': [(197, 827, 1306, 1024), *[(x0, y0, x1, y1) for y0, y1 in ((79, 356), (376, 644)) for x0, x1 in ((160, 433), (467, 734), (771, 1037), (1071, 1341))]],
}
def place(R, Q, box, reach=11):
    """How far the piece in this box stands from where it should: (x, y, how sure)."""
    x0, y0, x1, y1 = [int(v) for v in box]; x0, y0, x1, y1 = max(x0 - 6, 0), max(y0 - 6, 0), min(x1 + 6, 1536), min(y1 + 6, 1024); h, w = y1 - y0, x1 - x0
    P = np.pad(Q, reach); a = R[y0:y1, x0:x1]; b = P[y0:y1 + 2 * reach, x0:x1 + 2 * reach]; sh = (h + 2 * reach, w + 2 * reach); r = np.fft.ifft2(np.fft.fft2(b) * np.conj(np.fft.fft2(a, sh))).real[:2 * reach + 1, :2 * reach + 1]
    r = r / np.sqrt((np.abs(a) ** 2).sum() * (np.abs(Q[y0:y1, x0:x1]) ** 2).sum() + 1e-9); jj, ii = np.meshgrid(np.arange(-reach, reach + 1), np.arange(-reach, reach + 1)); r2 = r - .0035 * np.hypot(ii, jj)      # (two places as good as each other: the nearer)
    i, j = np.unravel_index(r2.argmax(), r2.shape)
    if not (0 < i < 2 * reach and 0 < j < 2 * reach): return 0, 0, 0
    q = lambda m, k, p: .5 * (p - m) / max(2 * k - m - p, 1e-6); return j - reach + q(r[i, j - 1], r[i, j], r[i, j + 1]), i - reach + q(r[i - 1, j], r[i, j], r[i + 1, j]), r[i, j]
def fit(a, ref, view, keep=None, see=None, say=''):
    a = a.astype(float); R, Q = edges(ref.astype(float), see), edges(a, see); num, den = np.zeros((2, 256, 384)), np.zeros((2, 256, 384)); S = 96
    for y in range(0, 1024 - S + 1, 32):                                                                                   # the rest of the room: gently
        for x in range(0, 1536 - S + 1, 32):
            if (np.abs(R[y:y + S, x:x + S]) ** 2).sum() < .015 * S * S: continue
            u, v, c = place(R, Q, (x + 6, y + 6, x + S - 6, y + S - 6), 5); c = max(c - .4, 0) ** 1.5
            for k, d in enumerate((u, v)): num[k, (y + S // 2) // 4, (x + S // 2) // 4] += c * np.clip(d, -3, 3); den[k, (y + S // 2) // 4, (x + S // 2) // 4] += c
    F = [nd.zoom(nd.gaussian_filter(n, 14) / (nd.gaussian_filter(m, 14) + 3e-5), 4, order=1, grid_mode=True, mode='nearest') for n, m in zip(num, den)]; told = []
    for b in PIECES.get(view, []):
        x0, y0, x1, y1 = b; u, v, c = place(R, Q, b); v = 0 if view == 'living-w' and x1 - x0 < 60 else v; cx, cy = (x0 + x1) / 2, (y0 + y1) / 2; w, h = x1 - x0, y1 - y0
        if c < .3: told.append((b, 'unsure', round(float(c), 2))); continue
        gx = gy = 0.0
        if w > 90: l, r = place(R, Q, (x0, y0, cx, y1)), place(R, Q, (cx, y0, x1, y1)); gx = (r[0] - l[0]) / (w / 2) if min(l[2], r[2]) > .4 and abs(l[0] - r[0]) < 4 else 0; u = (l[0] + r[0]) / 2 if gx else u
        if h > 90: l, r = place(R, Q, (x0, y0, x1, cy)), place(R, Q, (x0, cy, x1, y1)); gy = (r[1] - l[1]) / (h / 2) if min(l[2], r[2]) > .4 and abs(l[1] - r[1]) < 4 else 0; v = (l[1] + r[1]) / 2 if gy else v
        d = np.maximum(np.maximum(x0 - xx, xx - x1), np.maximum(y0 - yy, yy - y1))
        # (the window's steel posts: nothing beside them goes along)
        soft = 3 if view == 'living-w' and x1 - x0 < 60 else 11; m = np.clip(1 - (d - (0 if soft < 9 else 3)) / soft, 0, 1); m = m * m * (3 - 2 * m); X, Y = np.clip(xx, x0, x1) - cx, np.clip(yy, y0, y1) - cy
        F[0] = F[0] * (1 - m) + (u + gx * X) * m; F[1] = F[1] * (1 - m) + (v + gy * Y) * m; told.append((round(float(u), 1), round(float(v), 1)))
    dx, dy = (F if keep is None else [f * keep for f in F]); still = np.clip((np.hypot(dx, dy) - .15) / .2, 0, 1)[..., None]      # (where hardly anything moves: the picture itself, not a copy softened by a tenth of a pixel)
    z = np.dstack([nd.map_coordinates(a[..., c], (yy + dy, xx + dx), order=3, mode='nearest') for c in range(3)]).clip(0, 255)
    if say: print(f'   one shape {say}:', *told, flush=True)
    return a * (1 - still) + z * still
def keep(view):
    """The office's window and desk, where its sides meet the desk's own photograph, stay as they are (signed off); so do the curtains."""
    if view == 'bed-w': return np.clip((xx - 255) / 10, 0, 1) * np.clip((1345 - xx) / 10, 0, 1)      # (not the curtains)
    if view == 'office-n': return np.clip((xx - 300) / 60, 0, 1) * np.clip((xx - 480 + (850 - yy) * .6) / 60, 0, 1)
    if view == 'office-s': return np.clip((1370 - xx) / 40, 0, 1) * (1 - np.clip((xx - 1025) / 30, 0, 1) * np.clip((yy - 700) / 30, 0, 1))
    if view == 'living-s': return 1 - np.clip((xx - 1402) / 12, 0, 1) * np.clip((570 - yy) / 20, 0, 1)
    if view == 'living-n': return np.clip((xx - 243) / 20, 0, 1) + np.clip((yy - 540) / 40, 0, 1) * np.clip((243 - xx) / 1, 0, 1)
    if view == 'living-w': return np.clip((xx - 105) / 10, 0, 1) + np.clip((yy - 620) / 20, 0, 1) * (xx <= 105)
    return None
