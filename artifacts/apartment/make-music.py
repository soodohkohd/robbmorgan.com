#!/usr/bin/env python3
"""THE MUSIC ROOM's layout, on top of make-rooms.py's apartment: 12.5 x 9.5 ft, x 0-13 (north), y 13-23 (east).
South: the piano under the window. West: a sofa, the eight songs' covers framed over it. East: the hi-fi and the records.
North: the open door to the living room (hinged on its west side, as seen from there), guitars, an amplifier.
   ../../.venv-blender/bin/python make-music.py [view,...] [samples]   -> renders/raw-music-<n|e|s|w>-afternoon.png"""
import importlib.util, json, math, os, random, sys
import bpy, bmesh
H = os.path.dirname(os.path.abspath(__file__)); q = importlib.util.spec_from_file_location('rooms', H + '/make-rooms.py'); R = importlib.util.module_from_spec(q); q.loader.exec_module(R)
R.CAMS['music'] = (6.7, 18.2); R.EYES['music'] = 4.6; R.HORIZONS['music'] = 481; R.VIEWS.update({f'music-{d}': ('music', d) for d in 'nesw'})
WIN = (15.5, 20.9, 4.55, 7.7)
wall0, leaf0 = R.wall, R.leaf
def wall(axis, at, a, b, m, holes=(), **k):
    if (axis, at) == ('y', 0): holes = [*holes, WIN]
    return wall0(axis, at, a, b, m, holes, **k)
def leaf(x0, y0, x1, y1, m, top=7.4, handle=1):
    if (round(x0, 1), round(y0, 1)) == (13.1, 15.0): x0, y0, x1, y1 = 12.98, 15.03, 10.05, 14.78       # the music room's door stands open into it
    return leaf0(x0, y0, x1, y1, m, top) if abs(x1 - x0) < .2 or abs(y1 - y0) < .2 else swung(x0, y0, x1, y1, m, top)
def swung(x0, y0, x1, y1, m, top):
    before = set(bpy.data.objects); leaf0(x0, y0, x1, y0, m, top); e = bpy.data.objects.new('hinge', None); bpy.context.collection.objects.link(e); e.location = R.P(x0, y0, 0); bpy.context.view_layer.update()
    for o in set(bpy.data.objects) - before - {e}: o.parent = e; o.matrix_parent_inverse = e.matrix_world.inverted()
    e.rotation_euler[2] = -math.atan2(y1 - y0, x1 - x0) + math.pi
R.wall, R.leaf = wall, leaf
W, Eg, S_, N = ('x', 13.25, 1), ('x', 22.75, -1), ('y', .25, 1), ('y', 12.99 - .24, -1)
def extrude(pts, x0, x1, m):
    """An outline in (y, z), from x0 to x1."""
    b = bmesh.new(); f = b.faces.new([b.verts.new(R.P(x0, y, z)) for y, z in pts]); g = bmesh.ops.extrude_face_region(b, geom=[f]); v = [k for k in g['geom'] if isinstance(k, bmesh.types.BMVert)]
    bmesh.ops.translate(b, verts=v, vec=R.P(x1, 0, 0) - R.P(x0, 0, 0)); bmesh.ops.recalc_face_normals(b, faces=b.faces); me = bpy.data.meshes.new('ex'); b.to_mesh(me); b.free(); o = bpy.data.objects.new('ex', me); bpy.context.collection.objects.link(o); me.materials.append(m); return o
def guitar(y, z, body, x=12.66, electric=False):
    """Hung on the wall by its head; z = the middle of the lower bout."""
    pts = []
    for i in range(96):
        a = i / 96 * 2 * math.pi; s, c = math.sin(a), math.cos(a); zz = -c * .82 + .1; w = (.66 if zz < .1 else .5) * abs(s) ** .55; w *= 1 - .2 * math.exp(-((zz - .28) / .2) ** 2); pts.append((y + math.copysign(w, s), z + zz))
    if electric: pts = [(yy, zz + (.22 if abs(yy - y) > .28 and zz > z + .55 else 0)) for yy, zz in pts]
    d = .13 if electric else .33; extrude(pts, x, x - d, body); f = R.mat('ebony', (.02, .015, .012), .4)
    R.box(x - d - .05, y - .085, z + .25, x - d, y + .085, z + 2.45, f); R.box(x - d - .04, y - .15, z + 2.45, x - d + .02, y + .15, z + 3.05, body); R.box(x - .4, y - .1, z + 2.36, x + .09, y + .1, z + 2.44, R.STEEL)
    if electric: R.box(x - d - .03, y - .16, z - .1, x - d, y + .16, z + .02, R.BLACK); R.box(x - d - .03, y - .16, z + .15, x - d, y + .16, z + .27, R.BLACK)
    else: R.box(x - d - .03, y - .3, z - .3, x - d, y + .3, z - .22, f); o = R.cyl(0, 0, 0, .02, .19, R.BLACK); o.rotation_euler[1] = math.pi / 2; o.location = R.P(x - d - .012, y, z + .22)
def music():
    WA, BL, BR, ST = R.WALNUT, R.BLACK, R.BRASS, R.STEEL; wood = R.mat('piano', tex='black_walnut_veneer_01', size=2, tint=(.55, .42, .36), rough=.3); LE = R.mat('cognac', (.23, .085, .035), .45); IV = R.mat('ivory', (.82, .78, .7), .3)
    wall0('x', 23, -.3, 13, R.WALL2); 
    for f, a, b in ((W, .25, 12.6), (Eg, .25, 12.7)): R.flat(f, 0, 0, 0, 0)(a, b, 0, .42, 0, .05, R.WHITE, .015)
    for a, b in ((13.2, 14.68), (18.32, 22.7)): R.flat(N, 0, 0, 0, 0)(a, b, 0, .42, 0, .05, R.WHITE, .015)
    R.casing(N, 15, 18, 7.4, WA)
    # the window: black steel, two posts, a walnut sill
    y0, y1, z0, z1 = WIN
    for y in (y0 + .06, y0 + 1.8, y1 - 1.8, y1 - .06): R.box(-.1, y - .06, z0, .12, y + .06, z1, ST)
    for z in (z0, z1 - .12): R.box(-.1, y0, z, .12, y1, z + .12, ST)
    R.box(.1, y0 - .15, z0 - .12, .5, y1 + .15, z0, WA, .02)
    # the piano, an old upright, with its bench
    p0, p1 = 15.75, 20.65
    R.box(.32, p0, .1, 1.45, p1, 4.05, wood, .02); R.box(.28, p0 - .08, 4.05, 1.6, p1 + .08, 4.15, wood, .02); R.box(1.45, p0, 2.0, 2.4, p1, 2.32, wood, .02)
    for y in (p0, p1 - .22): R.box(1.45, y, .1, 2.45, y + .22, 2.62, wood, .03)
    R.box(1.62, p0 + .24, 2.32, 2.36, p1 - .24, 2.42, IV)
    for i in range(1, 52): R.box(1.62, p0 + .24 + i * (4.42 / 52) - .003, 2.41, 2.37, p0 + .24 + i * (4.42 / 52) + .003, 2.424, BL)
    for i in range(51):
        if i % 7 in (0, 1, 3, 4, 5): R.box(1.62, p0 + .24 + (i + 1) * (4.42 / 52) - .024, 2.42, 2.08, p0 + .24 + (i + 1) * (4.42 / 52) + .024, 2.47, BL)
    R.box(1.5, 17.3, 2.75, 1.56, 19.1, 3.6, wood); R.box(1.58, 17.55, 2.8, 1.62, 18.18, 3.5, R.PAPER); R.box(1.58, 18.22, 2.8, 1.62, 18.85, 3.5, R.PAPER)
    R.box(3.1, 17.1, 1.35, 4.2, 19.3, 1.62, LE, .06); R.box(3.15, 17.15, 1.2, 4.15, 19.25, 1.35, wood)
    for x in (3.2, 3.95):
        for y in (17.2, 19.05): R.box(x, y, 0, x + .15, y + .15, 1.2, wood)
    R.model('brass_vase_01', .95, 20.1, 4.15, 0, .45); R.model('potted_plant_04', .95, 16.3, 4.15, 0, 1.1)
    R.model('potted_plant_01', 1.2, 21.9, 0, 40, 1.1)
    # the sofa under the songs
    R.model('sofa_02', 6.6, 14.55, 0, 0, .98)
    for i in range(8): R.picture(f'song{i + 1}', W, 3.72 + (i % 4) * 1.92, 6.02 if i < 4 else 4.18, 1.3, 1.3, WA, .13, .06)
    # the listening wall: low walnut cabinet with the records, amplifier, turntable, speakers
    a, b, f, k = 2.5, 10.9, 21.35, 22.7
    for z in (.45, 2.55): R.box(a, f, z, b, k, z + .1, WA, .01)
    R.box(a, k - .08, .45, b, k, 2.65, WA)
    for i in range(6): x = a + (b - a - .1) * i / 5; R.box(x, f, .45, x + .1, k, 2.65, WA)
    for x in (a + .4, b - .5):
        for y in (f + .1, k - .25): R.box(x, y, 0, x + .12, y + .12, .45, ST)
    rnd = random.Random(5); pal = [(.05, .05, .06), (.3, .07, .04), (.5, .42, .3), (.04, .1, .13), (.35, .2, .05), (.6, .56, .5), (.1, .16, .1), (.2, .05, .1)]
    for i in range(5):
        x = a + .14 + (b - a - .1) * i / 5; e = a + (b - a - .1) * (i + 1) / 5 - .04
        while x < e - .04: w = rnd.uniform(.02, .05); R.box(x, f + rnd.uniform(.1, .16), .55, x + w - .004, f + 1.2, 1.62 + rnd.uniform(-.02, .02), R.mat(f'lp{rnd.randrange(8)}', pal[rnd.randrange(8)], .6)); x += w
    R.box(6.0, f + .1, 2.65, 7.5, f + 1.2, 3.0, WA, .02); R.box(6.02, f + .12, 3.0, 7.48, f + 1.18, 3.03, BL); R.cyl(6.62, f + .65, 3.03, 3.1, .5, BL); R.cyl(6.62, f + .65, 3.1, 3.105, .16, R.mat('label', (.5, .1, .04))); R.box(7.28, f + .3, 3.1, 7.32, f + 1.0, 3.14, R.BRASS)
    R.box(4.35, f + .15, 2.65, 5.75, f + 1.15, 3.12, WA, .01); R.box(4.4, f + .13, 2.69, 5.7, f + .15, 3.08, R.mat('brushed', (.6, .57, .5), .35, 1))
    for i, r in ((0, .1), (1, .06), (2, .06), (3, .06)): o = R.cyl(0, 0, 0, .08, r, BR); o.rotation_euler[0] = math.pi / 2; o.location = R.P(4.65 + i * .28, f + .1, 2.88)
    for x in (3.0, 8.95):
        R.box(x, f + .15, 2.65, x + 1.05, f + 1.2, 4.55, WA, .02); R.box(x + .06, f + .13, 2.72, x + .99, f + .15, 4.48, BL)
        for z, r in ((3.2, .38), (4.05, .17)): o = R.cyl(0, 0, 0, .03, r, R.mat('cone', (.05, .05, .055), .7)); o.rotation_euler[0] = math.pi / 2; o.location = R.P(x + .52, f + .12, z)
    R.model('industrial_pipe_lamp', 8.25, f + .7, 2.65, 270, 1.0); R.picture('sunshine', Eg, 6.75, 5.45, 3.2, 1.8, WA, .16)
    R.model('mid_century_lounge_chair', 10.9, 20.4, 0, 215, .88) if False else None
    # guitars and the amplifier
    spruce = R.mat('spruce', (.62, .33, .12), .3); red = R.mat('sunburst', (.33, .06, .02), .2); guitar(19.55, 4.35, spruce); guitar(21.35, 4.35, red, electric=True)
    R.box(11.75, 19.6, .1, 12.6, 21.5, 1.75, R.mat('tolex', (.03, .028, .026), .8), .05); R.box(11.72, 19.72, .22, 11.76, 21.38, 1.3, R.mat('grille', (.3, .22, .12), .9)); R.box(11.72, 19.72, 1.36, 11.76, 21.38, 1.62, R.mat('brushed', (.6, .57, .5), .35, 1))
    R.box(3.4, 16.4, 0, 10.4, 21.0, .035, R.RUG, .01)
if __name__ == '__main__':
    vs = sys.argv[1].split(',') if len(sys.argv) > 1 else ['n', 'e', 's', 'w']; n = int(sys.argv[2]) if len(sys.argv) > 2 else 96
    bpy.ops.wm.read_factory_settings(use_empty=True); R.DOOR = 6.7; R.mats(); R.build(); music(); R.light('afternoon')
    d = bpy.data.lights.new('portal', 'AREA'); d.shape = 'RECTANGLE'; d.size = 5.4 * R.FT; d.size_y = 3.1 * R.FT; d.energy = 60; d.color = (1, .95, .88); o = bpy.data.objects.new('portal', d); bpy.context.collection.objects.link(o); o.location = R.P(-.3, 18.2, 6.1); o.rotation_euler = (0, math.radians(-90), 0); o.visible_camera = False
    R.lamp('POINT', 6.5, 18, 8.4, 40, (1, .85, .7), .8)
    json.dump({k: v for k, v in R.PICS.items() if k.startswith('s')}, open(R.OUT + 'pictures-music.json', 'w'))
    for v in vs: R.shoot(v if '-' in v else 'music-' + v, 'afternoon', n); print('DONE', v, flush=True)
