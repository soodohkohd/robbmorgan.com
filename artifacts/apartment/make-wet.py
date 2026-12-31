#!/usr/bin/env python3
"""RAIN ON THE BALCONY (Robb: "water (rain) fall on the front of the balcony and rail during rain and storm"): where the floor gets wet, per view that shows it.
  make-wet.py render [view,...]   the floor alone, white, everything standing on it black (the 3D model) -> renders/deck-<view>.png
  make-wet.py finish              public/rooms/wet-<view>-<rain|storm>.png (how wet: darker boards), shine-<view>-<rain|storm>.png (the sky in the water on them): alpha only
How wet a board is follows from its place in FEET: from the rail inward, further in a storm, with an uneven edge. The drops themselves: rooms/balcony-rain.ts."""
import importlib.util, os, sys
import numpy as np
H = os.path.dirname(os.path.abspath(__file__)); P = H + '/../../code/public/rooms/'
VIEWS = {'living-w': (21, 12, 'w'), 'balcony-n': (21, 2.2, 'n'), 'balcony-s': (21, 2.2, 's')}
def render(vs):
    import bpy
    q = importlib.util.spec_from_file_location('ba', H + '/make-balcony.py'); BA = importlib.util.module_from_spec(q); q.loader.exec_module(BA); R = BA.R
    BA.K.scene(light=False); BA.balcony(); [bpy.data.objects.remove(o) for o in list(bpy.data.objects) if o.type == 'LIGHT']
    def flat(n, v): m = bpy.data.materials.new(n); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); e = t.nodes.new('ShaderNodeEmission'); e.inputs[0].default_value = (v, v, v, 1); o = t.nodes.new('ShaderNodeOutputMaterial'); t.links.new(e.outputs[0], o.inputs[0]); return m
    W, B = flat('white_', 1), flat('black_', 0)
    for o in bpy.data.objects:
        if o.type in ('MESH', 'CURVE'):
            for i, m in enumerate(o.data.materials): o.data.materials[i] = W if m == R.DECK else B
    s = bpy.context.scene; w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (0, 0, 0, 1); own = R.shoot
    for v in vs: own(v, 'deck', 12); print('DONE', v, flush=True); os.replace(f'{H}/renders/raw-{v}-deck.png', f'{H}/renders/deck-{v}.png')
def finish():
    from PIL import Image
    from scipy import ndimage as nd
    G = nd.gaussian_filter; r = np.random.default_rng(3); N = [G(r.normal(0, 1, (900, 2400)), s) for s in (16, 5)]; N = [n / n.std() for n in N]; DOT = G(r.normal(0, 1, (900, 2400)), 1.5); DOT /= DOT.std(); grain = G(r.normal(0, 1, (900, 2400)), (26, .8)); grain /= grain.std()        # (feet x 100: rows y -1.., cols x 12..; the grain runs along the boards, away from the sea)
    yy, xx = np.mgrid[:1024, :1536].astype(float); from PIL import ImageDraw
    # living-w is an older painting: its pots are not quite the model's (dry rings stood round them). Their own outlines, px of the view (79 rows lower in the picture)
    POTS = [[(283, 600), (394, 600), (396, 650), (389, 680), (366, 700), (335, 702), (304, 695), (284, 668), (279, 645)], [(550, 640), (612, 640), (606, 668), (613, 681), (622, 690), (621, 702), (600, 707), (568, 707), (546, 702), (545, 690), (556, 681), (561, 668)]]
    for v, (ex, ey, d) in VIEWS.items():
        a = np.asarray(Image.open(f'{H}/renders/deck-{v}.png').convert('RGBA').resize((1536, 1024), Image.LANCZOS)).astype(float); deck = np.clip((a[..., 0] / 255 * a[..., 3] / 255 - .3) / .5, 0, 1)
        if v == 'living-w':
            top = (yy > 739) & (yy < 930); full = np.maximum(deck, nd.grey_closing(deck, (1, 45)) * top * ((xx < 1000) | (xx > 1300) & (xx < 1330))); m = Image.new('L', (6144, 4096)); [ImageDraw.Draw(m).polygon([(a * 4, (b + 79) * 4) for a, b in p], fill=255) for p in POTS]; pots = np.asarray(m.resize((1536, 1024), Image.BOX)) / 255
            for x0, x1 in ((262, 412), (528, 640)): full = np.where((xx > x0) & (xx < x1) & (yy > 742) & (yy < 805) & (yy > 742 + (276 - xx) * .8), 1, full)
            deck = np.minimum(full, 1 - pots) * (1 - ((xx > 394) & (xx < 431) | (xx > 1319) & (xx < 1367)))      # (and the door frames)
        z = 4.6 * 768 / np.maximum(yy - 442, 1); side = (xx - 768) / 768 * z; x, y = {'w': (ex + side, ey - z), 'n': (ex + z, ey + side), 's': (ex - z, ey - side)}[d]
        at = lambda n: nd.map_coordinates(n, [(y + 1) * 100, (x - 12) * 100], order=1, mode='nearest')
        for wx, reach in (('rain', 1.5), ('storm', 2.8)):
            edge = reach * 1.15 + .09 * at(N[0]) * (1.6 if wx == 'storm' else 1) + .03 * at(N[1]); wet = np.clip((edge - y) / (.7 if wx == 'rain' else 1.6), 0, 1); wet = wet * wet * (3 - 2 * wet)
            spots = np.clip((at(DOT) - 2.1) * 2.2, 0, 1) * np.clip((edge + 1.2 - y) / 1.6, 0, 1); dark = np.maximum(wet, .55 * spots) * deck      # (single drops further in)
            graze = np.clip((z / 12) ** 1.2, .3, 1) if d == 'w' else np.clip(z / 9, .25, 1); film = np.clip(.62 + .3 * at(N[0]) + .16 * at(grain), 0, 1); shine = wet * deck * film * graze * np.clip((reach * .9 - y) / (reach * .9) + .25, 0, 1)
            for n, m, k in (('wet', dark, .5), ('shine', shine, .62)): i = Image.new('RGBA', (1536, 1024), (0, 0, 0, 0)); i.putalpha(Image.fromarray((G(m, .7) * k * 255).clip(0, 255).round().astype('uint8'))); i.save(f'{P}{n}-{v}-{wx}.png', optimize=True)
        print(v)
if __name__ == '__main__': render(sys.argv[2].split(',') if len(sys.argv) > 2 else list(VIEWS)) if sys.argv[1] == 'render' else finish()
