#!/usr/bin/env python3
"""THE KITCHEN one can walk into (Robb: "go inside the kitchen, not just look at it from the living room"): its layout, on top of make-rooms.py's
apartment, with every object where the living room's picture of it (living-e) shows it: positions read off that picture (40.4 px a foot on the back wall).
One stands between the island and the counter. East: sink, stove, shelves. North: the counter round the corner. South: the fridge, the wall to the hall,
the music room's door beyond. West: over the island and the living room to the balcony and the live sea.
   ../../.venv-blender/bin/python make-kitchen-room.py [view,...] [samples]   -> renders/raw-kitchen-<n|e|s|w>-afternoon.png"""
import importlib.util, json, math, os, sys
import bpy
from mathutils import Vector
H = os.path.dirname(os.path.abspath(__file__))
def load(n, f): q = importlib.util.spec_from_file_location(n, f'{H}/{f}'); m = importlib.util.module_from_spec(q); q.loader.exec_module(m); return m
M, B = load('music', 'make-music.py'), load('bedroom', 'make-bedroom.py'); R = M.R; own = M.R.leaf
def leaf(x0, y0, x1, y1, m, top=7.4, handle=1):      # (both doors stand open: the music room's and the bedroom's)
    return B.leaf(x0, y0, x1, y1, m, top) if (round(x0, 1), round(y0, 1)) == (30.9, 9.5) else own(x0, y0, x1, y1, m, top)
R.leaf = leaf; B.R = R; B.leaf0 = own; AT = (24.5, 25.8)
R.CAMS['kitchen'] = AT; R.EYES['kitchen'] = 4.6; R.HORIZONS['kitchen'] = 481; R.VIEWS.update({f'kitchen-{d}': ('kitchen', d) for d in 'nesw'})
NORTH, SOUTH = ('y', 30.75, -1), ('y', 18.25, 1)
def clear():
    """make-rooms.py's own, rougher kitchen out."""
    bpy.context.view_layer.update()
    for o in list(bpy.data.objects):
        if o.type != 'MESH': continue
        p = [o.matrix_world @ Vector(c) for c in o.bound_box]; x, y, z = [[q[i] / R.FT for q in p] for i in range(3)]; y = [-v for v in y]
        if min(x) > 18.2 and max(x) < 30.9 and min(y) > 19.4 and max(y) < 31.9 and max(z) < 9.05: bpy.data.objects.remove(o)
def lathe(x, y, z, prof, m, n=72):
    """A turned thing: (radius, height) pairs round an upright axis."""
    v, q = [], []
    for r, h in prof:
        for i in range(n): a = i / n * 2 * math.pi; v.append(R.P(x + r * math.cos(a), y + r * math.sin(a), z + h))
    for j in range(len(prof) - 1):
        for i in range(n): k = (i + 1) % n; q.append((j * n + i, j * n + k, (j + 1) * n + k, (j + 1) * n + i))
    me = bpy.data.meshes.new('lathe'); me.from_pydata(v, [], q); me.materials.append(m); o = bpy.data.objects.new('lathe', me); bpy.context.collection.objects.link(o); [setattr(p, 'use_smooth', True) for p in me.polygons]; return o
def bowl(x, y, z, r, h, m, t=.05):
    pr = [(0, 0), (r * .38, 0)] + [(r * (.38 + .62 * math.sin(a)), h * (1 - math.cos(a))) for a in [k * math.pi / 20 for k in range(1, 11)]]; lathe(x, y, z, pr + [(max(a - t, 0), b + (t if b < h * .9 else 0)) for a, b in reversed(pr)], m)
def tube(pts, r, m):
    c = bpy.data.curves.new('tube', 'CURVE'); c.dimensions = '3D'; c.bevel_depth = r * R.FT; c.bevel_resolution = 6; s = c.splines.new('POLY'); s.points.add(len(pts) - 1)
    for p, q in zip(s.points, pts): p.co = (*R.P(*q), 1)
    c.materials.append(m); bpy.context.collection.objects.link(bpy.data.objects.new('tube', c))
def kitchen():
    clear(); clay = R.mat('terracotta', (.42, .17, .08), .7); soil = R.mat('soil', (.03, .022, .016), .95)
    for o in [o for o in bpy.data.objects if o.name.startswith(('potted_plant_02_at', 'potted_plant_01_at')) and o.location.y > -3 * R.FT]:       # (the balcony's two pots, empty: their plants are drawn by the page)
        for k in list(o.children_recursive): bpy.data.objects.remove(k)
    lathe(15.1, 1.5, .02, [(0, 0), (.5, 0), (.74, .4), (.78, .8), (.7, 1.16), (.76, 1.2), (.76, 1.33), (.66, 1.33), (.64, 1.2)], clay); R.cyl(15.1, 1.5, 1.1, 1.22, .66, soil); lathe(18.5, 1.67, .02, [(0, 0), (.48, 0), (.46, .12), (.22, .26), (.26, .42), (.46, .7), (.52, 1.4), (.6, 1.45), (.6, 1.62), (.5, 1.62), (.48, 1.45)], clay); R.cyl(18.5, 1.67, 1.4, 1.5, .5, soil)
    WA, BL, BR, ST, SN = R.WALNUT, R.BLACK, R.BRASS, R.STEEL, R.STONE; OAK = R.mat('bowlwood', tex='black_walnut_veneer_01', size=.8, tint=(.9, .62, .36), rough=.35); WICK = R.mat('wicker', (.16, .085, .045), .8); GR = R.mat('cabinet', (.028, .05, .043), .42); ON = R.mat('onyx', (.012, .017, .017), .4); TI = R.mat('tile1', (.80, .75, .66), .18); SS = R.mat('steelpot', (.42, .38, .33), .28, 1); W = R.mat('china', (.85, .82, .76), .25)
    def pull(x0, x1, y, z): R.box(x0, y - .1, z, x1, y - .07, z + .035, BR, .008); [R.box(u - .015, y - .08, z, u + .015, y, z + .035, BR) for u in (x0 + .05, x1 - .05)]
    # the back run: cupboards, stone, the stove in it, tiles, two shelves
    for a, b in ((20.95, 22.0), (24.35, 30.75)): R.box(a, 29.9, 0, b, 31.75, .3, BL); R.box(a, 29.75, .3, b, 31.75, 2.9, GR); R.box(a, 29.65, 2.9, b, 31.75, 3.02, SN, .01)
    for a, b in ((20.97, 21.98), (24.38, 25.75), (25.77, 27.1), (27.12, 28.5)):
        for z0, z1 in ((.38, 2.12), (2.16, 2.82)): R.box(a + .02, 29.71, z0, b - .02, 29.75, z1, GR, .012)
        m = (a + b) / 2; pull(m - .27, m + .27, 29.71, 2.46); pull(b - .62, b - .12, 29.71, 1.95)
    a, b = 22.02, 24.33; R.box(a, 29.6, .1, b, 31.6, 3.0, ON, .02); R.box(a, 29.58, 3.0, b, 31.6, 3.06, ON, .015); R.box(a + .15, 29.56, .75, b - .15, 29.6, 2.2, BL, .02); R.box(a + .15, 29.45, 2.28, b - .15, 29.49, 2.33, BR, .01)
    for i in range(5): o = R.cyl(0, 0, 0, .1, .075, BR); o.rotation_euler[0] = math.pi / 2; o.location = R.P(a + .32 + i * .42, 29.54, 2.68)
    for x in (22.65, 23.7):
        for y in (30.15, 31.05): R.cyl(x, y, 3.06, 3.1, .2, BL); [R.box(x - .42 * c - .02 * s, y - .42 * s - .02 * c, 3.1, x + .42 * c + .02 * s, y + .42 * s + .02 * c, 3.15, BL) for c, s in ((1, 0), (0, 1))]
    R.model('vintage_electric_kettle', 23.35, 30.75, 3.15, 20, 1.0)
    R.box(20.95, 31.68, 3.02, 30.75, 31.75, 5.2, R.mat('grout', (.55, .51, .44), .8)); n = 34; s = (30.75 - 20.95) / n
    for i in range(n):
        for j in range(8): R.box(20.95 + i * s + .008, 31.655, 3.02 + j * .2725 + .008, 20.95 + (i + 1) * s - .008, 31.69, 3.02 + (j + 1) * .2725 - .008, TI)
    for z in (5.2, 6.5): R.box(21.15, 30.85, z, 30.75, 31.75, z + .13, WA, .01)
    # the sink and its tap, the bottles, the board
    R.box(26.0, 30.0, 2.94, 28.2, 31.2, 3.024, R.mat('basin', (.75, .72, .66), .3)); R.box(26.08, 30.08, 2.98, 28.12, 31.12, 3.03, R.mat('hollow', (.32, .3, .27), .35))
    x = 27.1; R.cyl(x, 31.4, 3.02, 3.1, .09, BR); R.cyl(x, 31.4, 3.1, 4.3, .045, BR); p = [(x, 31.4 - .3 * (1 - math.cos(t)), 4.3 + .3 * math.sin(t)) for t in [k * math.pi / 10 for k in range(11)]]
    tube([(x, 31.4, 4.2), *p, (x, 30.8, 4.0)], .045, BR); R.cyl(x, 30.8, 3.92, 4.1, .055, BR); R.box(x - .32, 31.38, 3.3, x, 31.42, 3.35, BR)
    for i, x in enumerate((30.12, 29.58, 29.03, 28.5)): g = R.mat(f'bottle{i}', ((.02, .03, .015), (.02, .03, .015), (.02, .03, .015), (.28, .27, .1))[i], .12); R.cyl(x, 31.2, 3.02, 3.62, .125, g); R.cyl(x, 31.2, 3.62, 3.8, .125, g, .045); R.cyl(x, 31.2, 3.8, 4.1, .045, g); R.cyl(x, 31.2, 3.2, 3.5, .127, W); R.cyl(x, 31.2, 4.0, 4.12, .05, BR)
    R.box(24.65, 30.45, 3.02, 25.7, 31.15, 3.12, WA, .03)
    # on the shelves
    bowl(29.8, 31.25, 5.33, .5, .26, OAK); R.model('brass_vase_01', 28.42, 31.25, 5.33, 0, .5); R.model('ceramic_vase_02', 26.5, 31.25, 5.33, 0, 1.0)
    for x in (23.9, 23.35, 22.85, 22.3): R.cyl(x, 31.25, 5.33, 5.6, .1, W, .155)
    R.model('potted_plant_04', 27.8, 31.25, 6.63, 0, .92); bowl(25.05, 31.25, 6.63, .7, .46, WICK)
    # round the corner, along the north wall
    R.box(28.9, 25.05, 0, 30.75, 29.75, .3, BL); R.box(28.75, 25, .3, 30.75, 29.75, 2.9, GR); R.box(28.65, 24.93, 2.9, 30.75, 29.7, 3.02, SN, .01)
    for a, b in ((25.02, 26.55), (26.57, 28.1), (28.12, 29.6)):
        for z0, z1 in ((.38, 2.12), (2.16, 2.82)): R.box(28.71, a + .02, z0, 28.75, b - .02, z1, GR, .012)
        m = (a + b) / 2; R.box(28.61, m - .27, 2.46, 28.64, m + .27, 2.495, BR, .008); R.box(28.61, b - .62, 1.95, 28.64, b - .12, 1.985, BR, .008)
    R.picture('kitchen-1', NORTH, 27.2, 5.95, 2.5, 1.66, WA, .26); R.picture('kitchen-2', SOUTH, 26.05, 5.75, 2.9, 1.93, WA, .28)
    # the fridge
    R.box(18.28, 29.55, 0, 20.92, 31.75, 6.67, ON, .015); R.box(18.3, 29.48, 2.28, 19.585, 29.55, 6.64, ON, .012); R.box(19.615, 29.48, 2.28, 20.9, 29.55, 6.64, ON, .012); R.box(18.3, 29.48, .22, 20.9, 29.55, 2.24, ON, .012)
    for x in (19.42, 19.76): R.box(x - .025, 29.36, 2.45, x + .025, 29.41, 4.68, BR, .01); [R.box(x - .02, 29.4, z, x + .02, 29.48, z + .05, BR) for z in (2.6, 4.45)]
    # the island, the stools with their backs to the living room, the bowl
    R.box(20.4, 21.9, .1, 27.6, 23.9, 2.9, WA); R.box(20.18, 21.4, 2.9, 27.78, 24.2, 3.05, SN, .015)
    for i in range(4): R.box(20.42 + i * 1.8, 23.9, .3, 22.18 + i * 1.8, 23.94, 2.8, WA, .012); R.box(21.0 + i * 1.8, 23.99, 2.4, 21.6 + i * 1.8, 24.02, 2.435, BR)
    for x in (21.5, 23.2, 24.9, 26.5): R.model('bar_chair_round_01', x, 20.7, 0, 0, 1.12)
    bowl(23.95, 22.7, 3.05, .62, .42, OAK)
    glow = R.mat('globe-lit', (.9, .8, .62), .3, emit=(1, .74, .42), power=1.6)
    for x in (21.6, 23.9, 26.1): lathe(x, 22.8, 6.5, [(0, -.5), *[(.72 * math.cos(a), .72 * math.sin(a)) for a in [math.radians(-44 + 134 * k / 30) for k in range(31)]]], glow); R.cyl(x, 22.8, 7.05, 7.3, .2, ST, .08); R.cyl(x, 22.8, 7.3, 8.95, .02, ST); R.cyl(x, 22.8, 8.93, 9, .2, ST); R.lamp('POINT', x, 22.8, 5.6, 12, (1, .72, .42), .5)
def scene(light=True):
    bpy.ops.wm.read_factory_settings(use_empty=True); R.DOOR = 6.7; R.mats(); R.build(); M.music(); B.bedroom(); kitchen(); light and R.light('afternoon')
if __name__ == '__main__':
    vs = sys.argv[1].split(',') if len(sys.argv) > 1 else ['n', 'e', 's', 'w']; n = int(sys.argv[2]) if len(sys.argv) > 2 else 96
    scene(); R.lamp('POINT', 24.5, 26.6, 8.5, 46, (1, .86, .7), .9)
    json.dump({k: v for k, v in R.PICS.items() if k.startswith('kitchen')}, open(R.OUT + 'pictures-kitchen.json', 'w'))
    for v in vs: R.shoot(v if '-' in v else 'kitchen-' + v, 'afternoon', n); print('DONE', v, flush=True)
