#!/usr/bin/env python3
"""The apartment behind the desk, built in 3D from the blueprint and photographed from one spot in each room.

  .venv-blender/bin/python artifacts/apartment/make-rooms.py <view|all> [time|all] [samples]

  (setup: python3.13 -m venv .venv-blender && .venv-blender/bin/pip install bpy pillow numpy; then get-assets.py, make-exterior.py)

Plan coordinates, in FEET, as on the blueprint: x runs north (right), y runs EAST (down the sheet, away from the sea), z up.
Every view is exactly 90 degrees wide from the room's one camera spot, so the views of a room are the sides of a cube and
the page can turn between them for real. 1670 x 1113, horizon at row 481 (the page shows the middle 941 rows)."""
import bpy, math, os, random, sys
from mathutils import Vector
HERE = os.path.dirname(os.path.abspath(__file__)); AS = HERE + '/assets/'; OUT = HERE + '/renders/'
FT = .3048
P = lambda x, y, z: Vector((x * FT, -y * FT, z * FT))
# THE OFFICE CAMERA IS THE DESK PHOTO'S (1670 x 941, taken as 90 degrees wide, so 835 px = 45 degrees). Read off the photo:
# horizon at row 193; the monitor (2.1 ft wide = 520 px) stands 3.4 ft away with its foot 382 px under the horizon, so the
# eye is 1.56 ft above the desk top (4.08 above the floor); the desk's far edge (307 px under) is 4.24 ft away, the window
# 4.7; the posts (px 541 and 1407) are 1.66 ft left and 3.2 right of the eye. Only from this spot do the side views meet it.
CAMS = {'office': (5.2, 4.7), 'living': (21.0, 12.0)}
EYES = {'office': 4.08, 'living': 4.6}
VIEWS = {f'{r}-{d}': (r, d) for r in CAMS for d in 'nesw' if (r, d) != ('office', 'w')}
YAW = {'w': 0, 'n': -90, 'e': 180, 's': 90}
W, H = 1670, 1113
HORIZONS = {'office': 365, 'living': 481}    # rows; the office's leave 748 below it, as the photo has
DOOR = 6.7                                   # (the living room's pictures were made with 7.4)

# ---------------------------------------------------------------- materials
def mat(name, color=(.8, .8, .8), rough=.6, metal=0, tex=None, size=1.5, tint=None, emit=None, power=1, nor=.6, img=None, turn=0):
    m = bpy.data.materials.get(name)
    if m: return m
    m = bpy.data.materials.new(name); m.use_nodes = True; n = m.node_tree.nodes; l = m.node_tree.links
    b = n['Principled BSDF']; b.inputs['Base Color'].default_value = (*color, 1)
    b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    if emit: b.inputs['Emission Color'].default_value = (*emit, 1); b.inputs['Emission Strength'].default_value = power
    if tex:
        co = n.new('ShaderNodeTexCoord'); mp = n.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (1 / size,) * 3; mp.inputs['Rotation'].default_value = (0, 0, math.radians(turn))
        l.new(co.outputs['Object'], mp.inputs['Vector'])
        def im(kind, data):
            f = f'{AS}tex/{tex}_{kind}.jpg'
            if not os.path.exists(f): return None
            t = n.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(f, check_existing=True); t.projection = 'BOX'; t.projection_blend = .1
            if data: t.image.colorspace_settings.name = 'Non-Color'
            l.new(mp.outputs['Vector'], t.inputs['Vector']); return t
        c = im('col', 0)
        if c:
            if tint:
                x = n.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.blend_type = 'MULTIPLY'; x.inputs['Factor'].default_value = 1
                l.new(c.outputs['Color'], x.inputs[6]); x.inputs[7].default_value = (*tint, 1); l.new(x.outputs[2], b.inputs['Base Color'])
            else: l.new(c.outputs['Color'], b.inputs['Base Color'])
        r = im('rough', 1)
        if r: l.new(r.outputs['Color'], b.inputs['Roughness'])
        g = im('nor', 1)
        if g: q = n.new('ShaderNodeNormalMap'); q.inputs['Strength'].default_value = nor; l.new(g.outputs['Color'], q.inputs['Color']); l.new(q.outputs['Normal'], b.inputs['Normal'])
    return m

def mats():
    global DESK, WALL, WALL2, CEIL, FLOOR, WALNUT, STEEL, BRASS, DECK, WHITE, LINEN, RUG, RUG2, STONE, CAB, BLACK, PAPER, TILE
    WALL = mat('wall', tex='white_plaster_02', size=2.2, tint=(1.0, .9, .77), nor=.08)
    WALL2 = mat('wall2', tex='white_plaster_02', size=2.2, tint=(1.25, 1.18, 1.08), nor=.08)
    CEIL = mat('ceil', (.8, .78, .74), .9)
    FLOOR = mat('floor', tex='herringbone_parquet', size=1.6, tint=(.62, .5, .42))
    WALNUT = mat('walnut', tex='black_walnut_veneer_01', size=1.1, tint=(.30, .19, .13))
    DESK = mat('desk', tex='black_walnut_veneer_01', size=1.6, tint=(.085, .04, .022), rough=.45, turn=90)      # the grain runs along the desk, left to right in the photo
    STEEL = mat('steel', (.012, .012, .013), .38, .4)
    BRASS = mat('brass', (.55, .36, .13), .3, 1)
    DECK = mat('deck', tex='wood_floor_deck', size=1.6)
    WHITE = mat('white', (.82, .8, .76), .5); PAPER = mat('paper', (.86, .84, .79), .9)
    RUG = mat('rug', tex='poly_wool_herringbone', size=.5, tint=(.75, .62, .5)); RUG2 = mat('rug2', tex='rough_linen', size=.7, tint=(.9, .84, .74))
    STONE = mat('stone', (.72, .7, .66), .22); CAB = mat('cab', (.055, .075, .07), .45); BLACK = mat('black', (.015, .015, .016), .3)
    TILE = mat('tile', (.8, .78, .72), .16)
    LINEN = bpy.data.materials.new('linen'); LINEN.use_nodes = True; n = LINEN.node_tree.nodes; l = LINEN.node_tree.links; n.clear()
    o = n.new('ShaderNodeOutputMaterial'); d = n.new('ShaderNodeBsdfDiffuse'); t = n.new('ShaderNodeBsdfTranslucent'); s = n.new('ShaderNodeBsdfTransparent')
    for q in (d, t): q.inputs['Color'].default_value = (.88, .83, .74, 1)
    a = n.new('ShaderNodeMixShader'); a.inputs[0].default_value = .55; c = n.new('ShaderNodeMixShader'); c.inputs[0].default_value = .16
    l.new(d.outputs[0], a.inputs[1]); l.new(t.outputs[0], a.inputs[2]); l.new(a.outputs[0], c.inputs[1]); l.new(s.outputs[0], c.inputs[2]); l.new(c.outputs[0], o.inputs[0])

# ---------------------------------------------------------------- shapes
def box(x0, y0, z0, x1, y1, z1, m, bevel=0):
    x0, x1 = sorted((x0, x1)); y0, y1 = sorted((y0, y1)); z0, z1 = sorted((z0, z1))
    bpy.ops.mesh.primitive_cube_add(size=1, location=P((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)); o = bpy.context.object
    o.scale = ((x1 - x0) * FT, (y1 - y0) * FT, (z1 - z0) * FT); bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    o.data.materials.append(m)
    if bevel: b = o.modifiers.new('b', 'BEVEL'); b.width = bevel * FT; b.segments = 3
    return o
def cyl(x, y, z0, z1, r, m, r2=None):
    bpy.ops.mesh.primitive_cone_add(vertices=48, radius1=r * FT, radius2=(r if r2 is None else r2) * FT, depth=(z1 - z0) * FT, location=P(x, y, (z0 + z1) / 2))
    o = bpy.context.object; o.data.materials.append(m); bpy.ops.object.shade_auto_smooth(); return o
def ball(x, y, z, r, m):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=24, radius=r * FT, location=P(x, y, z)); o = bpy.context.object; o.data.materials.append(m); bpy.ops.object.shade_smooth(); return o
def model(name, x, y, z=0, rot=0, scale=1.0, only=None):
    """Stand a downloaded model at x, y with its foot at z. rot 0 faces east, 90 north, 180 west, 270 south."""
    before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=f'{AS}{name}/{name}.gltf'); new = [o for o in bpy.data.objects if o not in before]
    if only: 
        for o in list(new):
            if o.type == 'MESH' and not any(k in o.name for k in only): bpy.data.objects.remove(o); new.remove(o)
    e = bpy.data.objects.new(name + '_at', None); bpy.context.collection.objects.link(e)
    for o in new:
        if o.parent is None: o.parent = e
    e.scale = (scale,) * 3; e.rotation_euler = (0, 0, math.radians(rot)); bpy.context.view_layer.update()
    pts = [o.matrix_world @ Vector(c) for o in new if o.type == 'MESH' for c in o.bound_box]
    lo = Vector(min(p[i] for p in pts) for i in range(3)); hi = Vector(max(p[i] for p in pts) for i in range(3))
    e.location = P(x, y, z) - Vector(((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, lo.z)); return e
def wall(axis, at, a, b, m, holes=(), t=.25, top=9):
    """A wall along x (axis 'x', at y) or y (axis 'y', at x), from a to b, with holes (from, to, bottom, top)."""
    put = lambda u0, u1, z0, z1: (box(u0, at - t, z0, u1, at + t, z1, m) if axis == 'x' else box(at - t, u0, z0, at + t, u1, z1, m)) if u1 - u0 > .01 and z1 - z0 > .01 else None
    u = a
    for h0, h1, z0, z1 in sorted(holes): put(u, h0, 0, top); put(h0, h1, 0, z0); put(h0, h1, z1, top); u = h1
    put(u, b, 0, top)
def flat(face, u, z, w, h, out=.0):
    """Corners helper for things hung on a wall. face = (axis, at, sign): the wall's surface and which way it looks."""
    ax, at, s = face
    return lambda a0, a1, z0, z1, d0, d1, m, bv=0: (box(u + a0, at + s * d0, z + z0, u + a1, at + s * d1, z + z1, m, bv) if ax == 'x' else box(at + s * d0, u + a0, z + z0, at + s * d1, u + a1, z + z1, m, bv))
PICS = {}
def picture(key, face, u, z, w, h, frame=None, matw=.2, fw=.09):
    """A framed picture, w x h feet inside its mount; the PICTURE itself is blank here: the real file is laid in by finish.py."""
    q = flat(face, u, z, w, h); f = frame or WALNUT; W2, H2 = w / 2 + matw, h / 2 + matw
    q(-W2, W2, -H2, H2, .02, .06, WHITE); q(-w / 2, w / 2, -h / 2, h / 2, .06, .07, PAPER)
    for a in ((-W2 - fw, W2 + fw, H2, H2 + fw), (-W2 - fw, W2 + fw, -H2 - fw, -H2), (-W2 - fw, -W2, -H2, H2), (W2, W2 + fw, -H2, H2)): q(*a, 0, .13, f, .012)
    PICS[key] = (face, u, z, w, h)
def casing(face, a, b, top, m):
    q = flat(face, 0, 0, 0, 0); q(a - .3, a, 0, top + .3, 0, .07, m, .01); q(b, b + .3, 0, top + .3, 0, .07, m, .01); q(a - .3, b + .3, top, top + .3, 0, .075, m, .01)
def leaf(x0, y0, x1, y1, m, top=7.4, handle=1):
    """A door leaf between two plan points (along x or y), two sunk panels each side and a lever."""
    t = .075; alongx = abs(x1 - x0) > abs(y1 - y0)
    def q(u0, u1, z0, z1, d0, d1, mm, bv=0):
        L = abs(x1 - x0) if alongx else abs(y1 - y0); sx = 1 if (x1 > x0 or y1 > y0) else -1
        if alongx: return box(x0 + sx * u0 * L, y0 + d0, z0, x0 + sx * u1 * L, y0 + d1, z1, mm, bv)
        return box(x0 + d0, y0 + sx * u0 * L, z0, x0 + d1, y0 + sx * u1 * L, z1, mm, bv)
    q(0, 1, .03, top - .03, -t * .45, t * .45, m)
    for u0, u1 in ((0, .15), (.85, 1)): q(u0, u1, .03, top - .03, -t, t, m, .015)
    for z0, z1 in ((.03, .9), (3.0, 3.5), (top - .6, top - .03)): q(.15, .85, z0, z1, -t, t, m, .015)
    for s in (-1, 1): q(.915, .935, 3.15, 3.45, s * t, s * (t + .02), BLACK); q(.92, .935, 3.28, 3.32, s * t, s * (t + .16), BLACK); q(.79, .935, 3.28, 3.32, s * (t + .13), s * (t + .17), BLACK, .008)
def curtain(x0, x1, y, seed=1, z1=8.75):
    r = random.Random(seed); n = 260; v = []; f = []; ph = r.random() * 6
    for i in range(n + 1):
        u = i / n; d = .13 * math.sin(u * (x1 - x0) * 11 + ph + .8 * math.sin(u * 9)) + .04 * math.sin(u * 60 + ph)
        for z, k in ((.05, 1.25), (3, 1.1), (6, 1), (z1, .75)): v.append(P(x0 + (x1 - x0) * u, y + d * k, z))
    for i in range(n):
        for j in range(3): a = i * 4 + j; f.append((a, a + 4, a + 5, a + 1))
    me = bpy.data.meshes.new('curtain'); me.from_pydata(v, [], f); o = bpy.data.objects.new('curtain', me); bpy.context.collection.objects.link(o); me.materials.append(LINEN)
    for p in me.polygons: p.use_smooth = True
def steelwindow(y, a, b, posts, z0, z1, rail=None):
    for p in posts: box(p - .11, y - .2, z0, p + .11, y + .2, z1, STEEL, .01)
    for z in (z0, z1 - .2): box(a, y - .2, z, b, y + .2, z + .2, STEEL, .01)
def books(x0, x1, y, z, h, r, depth=.62, gap=.06):
    """A run of old and new books along x, spines toward -y (west)."""
    pal = [(.16, .03, .025), (.03, .055, .05), (.02, .03, .07), (.2, .12, .05), (.32, .24, .14), (.05, .03, .02), (.09, .1, .06), (.45, .38, .27), (.02, .02, .022), (.13, .055, .03)]
    x = x0
    while x < x1 - .05:
        w = min(r.uniform(.07, .19), x1 - x); k = r.randrange(len(pal)); hh = h * r.uniform(.72, .97); d = depth * r.uniform(.82, 1)
        box(x + .004, y, z, x + w - .004, y + d, z + hh, mat(f'book{k}', pal[k], .55), .012)
        if r.random() < .55:
            for zz in (.13, .82): box(x + .004, y - .003, z + hh * zz, x + w - .004, y + .02, z + hh * zz + .02, BRASS)
        x += w
def lamp(kind, x, y, z, power, color, size=.3, aim=None, spot=70):
    d = bpy.data.lights.new('L', kind); d.energy = power; d.color = color
    if kind == 'SPOT': d.spot_size = math.radians(spot); d.spot_blend = .8; d.shadow_soft_size = size * FT
    elif kind == 'AREA': d.size = size * FT
    elif kind == 'SUN': d.angle = math.radians(1.2)
    else: d.shadow_soft_size = size * FT
    o = bpy.data.objects.new('L', d); bpy.context.collection.objects.link(o); o.location = P(x, y, z)
    if aim: o.rotation_euler = (P(*aim) - o.location).to_track_quat('-Z', 'Y').to_euler()
    o.visible_camera = False; return o

# ---------------------------------------------------------------- the apartment
NORTH_OFFICE = ('y', 12.75, -1); SOUTH_OFFICE = ('y', .25, 1); SOUTH_LIVING = ('y', 13.25, 1); NORTH_LIVING = ('y', 30.75, -1)
def build():
    r = random.Random(7)
    box(-.3, 0, -.3, 31.3, 32.3, 0, FLOOR); box(-.3, 0, 9, 31.3, 32.3, 9.4, CEIL); box(12.9, -.4, -.35, 31.1, 4.9, .012, DECK)
    # outside walls and windows
    wall('y', 0, -.3, 32, WALL); wall('x', 32, 0, 31, WALL2, [(14, 17, 0, 7.4)])
    wall('x', 0, -.3, .7, WALL); wall('x', 0, 12.7, 13, WALL); box(.7, -.25, 0, 12.7, .25, 1.6, WALL); box(.7, -.25, 8.6, 12.7, .25, 9, WALL)
    steelwindow(0, .7, 12.7, (.8, 3.54, 8.4, 12.6), 1.6, 8.6); box(.7, .2, 1.5, 12.7, .55, 1.62, WALNUT, .02)
    wall('x', 5, 13.2, 13.6, WALL2); wall('x', 5, 30.4, 30.8, WALL2); box(13.6, 4.75, 8.6, 30.4, 5.25, 9, WALL2)
    steelwindow(5, 13.6, 30.4, (13.7, 17.8, 22, 26.2, 30.3), 0, 8.6)
    # office | living wall: the office's side and the living room's are painted differently
    for at, m in ((12.88, WALL), (13.12, WALL2)):
        wall('y', at, -.25, 32 if m is WALL2 else 13, m, [(8.5, 11.5, 0, DOOR), (15, 18, 0, 7.4), (24.5, 27, 0, 7.4), (29, 31, 0, 7.4)] if m is WALL2 else [(8.5, 11.5, 0, DOOR)], t=.13)
    wall('x', 13, -.3, 12.75, WALL); wall('y', 31, -.3, 32, WALL2, [(9.5, 12.5, 0, 7.4)]); wall('y', 18, 22.5, 32, WALL2)
    # doors
    for a, b in ((8.5, 11.5), (15, 18), (24.5, 27), (29, 31)): casing(SOUTH_LIVING, a, b, 7.4, WALNUT)
    casing(NORTH_OFFICE, 8.5, 11.5, DOOR, WALNUT); casing(NORTH_LIVING, 9.5, 12.5, 7.4, WALNUT); casing(('x', 31.75, -1), 14, 17, 7.4, WALNUT)
    for y in (8.5, 11.5): box(12.74, y - (.0 if y < 10 else .05), 0, 13.26, y + (.05 if y < 10 else .0), DOOR, WALNUT)
    box(12.74, 8.5, DOOR - .05, 13.26, 11.5, DOOR, WALNUT)
    leaf(12.7, 11.52, 9.75, 11.52, WALNUT, DOOR)                       # the office door, standing open against the bookcase end
    leaf(13.1, 15.03, 13.1, 17.97, WALNUT); leaf(13.1, 24.53, 13.1, 26.97, WALNUT); leaf(13.1, 29.03, 13.1, 30.97, WALNUT)
    leaf(30.9, 9.53, 30.9, 12.47, WALNUT); leaf(14.03, 31.85, 16.97, 31.85, WALNUT)
    # baseboards
    for f, a, b in ((SOUTH_OFFICE, .25, 12.75), (NORTH_OFFICE, .25, 8.2), (SOUTH_LIVING, 5.25, 8.2), (SOUTH_LIVING, 11.8, 14.7), (SOUTH_LIVING, 18.3, 24.2), (NORTH_LIVING, 5.25, 9.2), (NORTH_LIVING, 12.8, 25)):
        flat(f, 0, 0, 0, 0)(a, b, 0, .42, 0, .05, WALNUT if f in (SOUTH_OFFICE, NORTH_OFFICE) else WHITE, .015)
    # ---- office
    curtain(.3, 2.75, .62, 3); box(.3, .55, 8.68, 12.7, .62, 8.75, STEEL)
    # The desk ends 3 ft either side of the eye (Robb: short, and the same on both sides). Beyond its right end the photo
    # still shows walnut up to the glass: that is a narrow sill of the same wood and height, on to the wall.
    box(2.2, .46, 2.38, 8.2, 3.4, 2.52, DESK, .03); box(8.2, .46, 2.40, 12.7, 1.45, 2.52, DESK, .02); box(8.2, .5, 1.6, 12.7, 1.3, 2.4, WALL)
    for x in (2.35, 7.9): box(x, .6, 0, x + .15, 3.25, 2.38, STEEL)
    box(2.6, 3.9, 0, 9.4, 11.0, .035, RUG, .01)
    y = 6.0
    for k, u, w, h in (('cs50p', 6.05, 1.62, .956), ('cs50x', 3.3, 1.62, .956), ('calarts', 4.8, 1.4, 1.07)): picture(k, SOUTH_OFFICE, u, 3.05 if k == 'calarts' else 4.95, w, h)      # (as rehung: finish.py HANG)
    model('modern_wooden_cabinet', .95, 6.3, 0, 90, .68)
    model('Camera_01', 1.05, 5.0, 1.52, 100); model('potted_plant_04', .9, 7.9, 1.52, 0, 1.15); model('mantel_clock_01', .9, 6.4, 1.52, 90)
    model('industrial_pipe_lamp', .9, 4.1, 1.52, 60, 1.1)
    model('mid_century_lounge_chair', 2.3, 10.55, 0, 125, .92)
    picture('coast', NORTH_OFFICE, 5.6, 4.95, 3.3, 2.2, STEEL, .32)
    model('potted_plant_02', 11.7, 2.4, 0, 200, 1.35); model('Ukulele_01', 12.45, 6.9, 0, 270)
    bpy.data.objects['Ukulele_01_at'].rotation_euler[1] = math.radians(-9)
    model('vintage_suitcase', 12.15, 5.0, 0, 270, .5)
    # the bookcase, wall to door, spines toward the desk
    bx0, bx1, by = .4, 9.45, 11.7
    box(bx0, 12.6, 0, bx1, 12.74, 8.3, WALNUT); box(bx0, by, 0, bx1, 12.7, .3, WALNUT); box(bx0 - .02, by - .04, 8.2, bx1 + .02, 12.74, 8.4, WALNUT, .02)
    cols = [bx0 + (bx1 - bx0) * i / 4 for i in range(5)]
    for c in cols: box(c - .05, by, .3, c + .05, 12.7, 8.2, WALNUT, .01)
    zs = [.3, 1.75, 3.15, 4.55, 5.85, 7.05]
    for z in zs: box(bx0, by, z - .06, bx1, 12.7, z + .04, WALNUT, .01)
    deco = {(1, 3): 'novel1', (2, 3): 'novel2', (0, 2): 'model:vintage_binocular', (3, 4): 'model:brass_vase_01', (0, 4): 'model:bronze_whale_statue', (3, 2): 'model:seadogs_compass', (2, 1): 'model:wicker_basket_01', (1, 5): 'model:ceramic_vase_02'}
    for i in range(4):
        for j in range(6):
            a, b = cols[i] + .07, cols[i + 1] - .07; z = zs[j] + .04; h = (zs[j + 1] if j < 5 else 8.2) - zs[j] - .14; d = deco.get((i, j)); m = (a + b) / 2
            if d and d.startswith('novel'):
                books(a, m - .52, by + .12, z, h, r); books(m + .52, b, by + .12, z, h, r)
                PICS[d] = (('x', by + .18, -1), m, z + .57, .72, 1.1); box(m - .36, by + .18, z + .02, m + .36, by + .26, z + 1.12, PAPER)
            elif d:
                n = d[6:]; sc = {'vintage_binocular': 1, 'brass_vase_01': .5, 'bronze_whale_statue': .28, 'seadogs_compass': 1.3, 'wicker_basket_01': 1.05, 'ceramic_vase_02': .85}[n]
                left = r.random() < .5; c = b - .55 if left else a + .55
                if n == 'wicker_basket_01': c = m
                else: books(a if left else a + 1.1, b - 1.1 if left else b, by + .12, z, h, r)
                model(n, c, by + .5, z, 180 if n != 'bronze_whale_statue' else 230, sc)
            elif (i, j) in ((3, 3), (0, 1)): model('book_encyclopedia_set_01', m, by + .42, z, 180, 1.05)
            else:
                e = b - r.choice((0, 0, .3, .6)); books(a, e, by + .12, z, h, r)
    box(3.9, 7.7, 2.05, 8.1, 7.72, 2.06, PAPER) if False else None
    # ---- living room
    box(17.3, 7.2, 0, 27.2, 16.6, .04, RUG2, .01); model('sofa_02', 22, 16.1, .04, 180, 1.25); model('modern_coffee_table_01', 22, 10.2, .04, 90, 1.0)
    model('chess_set', 21.4, 10.2, 1.32, 20, .62); model('wooden_bowl_01', 23, 10.25, 1.32, 0, .8)
    model('mid_century_lounge_chair', 28.4, 7.4, 0, 305, .95); model('potted_plant_01', 29.8, 6.0, 0, 30, 1.25); model('potted_plant_02', 14.7, 6.4, 0, 80, 1.25)
    model('round_wooden_table_01', 28.2, 16.3, 0, 0, .82)
    for a in (75, 195, 315): model('dining_chair_02', 28.2 + 1.95 * math.sin(math.radians(a)), 16.3 + 1.95 * math.cos(math.radians(a)), 0, a + 180, .95)
    model('ceramic_vase_01', 28.2, 16.3, 2.7, 0, .9)
    picture('sunset', NORTH_LIVING, 15.6, 5.2, 2.7, 1.8, STEEL, .3); picture('palms', NORTH_LIVING, 7.4, 5.2, 1.6, 2.4, STEEL, .28)
    picture('bay', SOUTH_LIVING, 13.25, 5.2, 1.5, 2.2, STEEL, .26); picture('pier', SOUTH_LIVING, 6.9, 5.2, 1.6, 2.4, STEEL, .26)
    curtain(13.7, 15.7, 5.75, 5); curtain(28.4, 30.3, 5.75, 9); box(13.4, 5.6, 8.68, 30.6, 5.68, 8.75, STEEL)
    # loggia: rail, planters, a table for two
    box(13.2, -.2, 0, 30.8, .15, .12, STEEL); box(13.2, -.06, 3.4, 30.8, .1, 3.52, STEEL, .01)
    for i in range(6): x = 13.3 + i * 3.48; box(x - .06, -.04, 0, x + .06, .08, 3.45, STEEL)
    for z in (.7, 1.25, 1.8, 2.35, 2.9): box(13.2, .01, z, 30.8, .03, z + .02, STEEL)
    model('outdoor_table_chair_set_01', 26.6, 2.5, .02, 90, .95); model('potted_plant_02', 15, 1.5, .02, 150, 1.1); model('potted_plant_01', 18.3, 1.1, .02, 0, .8)
    box(12.75, -.3, 8.6, 31.25, 5, 9, WALL2)
    # kitchen
    box(18.25, 29.8, 0, 30.75, 31.75, .3, BLACK); box(18.25, 29.75, .3, 30.75, 31.75, 2.9, CAB); box(18.25, 29.65, 2.9, 30.75, 31.75, 3.02, STONE, .01)
    box(28.75, 25, .3, 30.75, 29.8, 2.9, CAB); box(28.65, 24.95, 2.9, 30.75, 29.8, 3.02, STONE, .01)
    for i in range(6): x = 20.95 + i * 1.55; box(x, 29.72, .4, x + 1.48, 29.76, 2.82, CAB, .012); box(x + .5, 29.66, 2.55, x + 1.0, 29.69, 2.59, BRASS)
    box(18.25, 31.7, 3.02, 30.75, 31.76, 5.2, TILE)
    for z in (5.2, 6.5): box(21.2, 30.75, z, 30.75, 31.75, z + .13, WALNUT, .01)
    box(18.3, 29.5, 0, 20.9, 31.7, 6.6, BLACK, .02); box(19.58, 29.46, .3, 19.6, 29.52, 6.4, STEEL)
    for x in (19.45, 19.73): box(x - .02, 29.36, 2.4, x + .02, 29.42, 4.6, BRASS)
    model('vintage_electric_kettle', 23.4, 30.7, 3.02, 20); model('wooden_cutting_board', 25.2, 30.9, 3.02, 90); model('wine_bottles_01', 28.6, 31.2, 3.02, 0, .95)
    model('tea_set_01', 23.2, 31.2, 5.33, 0, .75); model('ceramic_vase_02', 26.5, 31.2, 5.33); model('brass_vase_01', 28.4, 31.25, 5.33, 0, .5); model('wooden_bowl_01', 29.8, 31.2, 5.33, 0, .9)
    model('ceramic_vase_01', 22.4, 31.2, 6.63, 0, .8); model('wicker_basket_01', 25, 31.2, 6.63); model('potted_plant_04', 27.4, 31.2, 6.63); 
    box(20.4, 21.9, .1, 27.6, 23.9, 2.9, WALNUT); box(20.2, 21.4, 2.9, 27.8, 24.2, 3.05, STONE, .015)
    for x in (21.5, 23.2, 24.9, 26.5): model('bar_chair_round_01', x, 20.7, 0, 0, 1.12)      # (backs toward the living room, Robb)
    model('wooden_bowl_01', 24.2, 22.7, 3.05)
    for x in (21.8, 24, 26.2): model('modern_ceiling_lamp_01', x, 22.8, 6.0, 0, .96)
    model('modern_ceiling_lamp_01', 28.2, 16.3, 5.8, 0, 1.02)
    model('wall_clock', 16, 31.6, 7.75, 180) if False else None
    box(17.1, 24, 1.4, 17.72, 28, 1.55, WALNUT, .02)

LIGHT = {  # sky colour + strength, sun (colour, strength, direction it comes FROM: north, up, west), lamps, exposure
    'morning':   dict(sky=(.80, .90, 1.0), sky_k=2.6, sun=None, lamps=0, ex=4.5),
    'afternoon': dict(sky=(.62, .80, 1.0), sky_k=3.0, sun=((1, .93, .82), 5.5, (.5, 1.25, .62)), lamps=0, ex=4.0),
    'evening':   dict(sky=(1.0, .60, .30), sky_k=1.5, sun=((1, .50, .20), 4.2, (.55, .36, 1)), lamps=.45, ex=3.6),
    'night':     dict(sky=(.10, .17, .34), sky_k=.12, sun=((.5, .65, 1), .06, (.5, .7, 1)), lamps=1, ex=2.4),
}
def light(t):
    L = LIGHT[t]; w = bpy.data.worlds.new('w'); bpy.context.scene.world = w; w.use_nodes = True; bg = w.node_tree.nodes['Background']
    n = w.node_tree.nodes; l = w.node_tree.links; co = n.new('ShaderNodeTexCoord'); s = n.new('ShaderNodeSeparateXYZ'); m = n.new('ShaderNodeValToRGB')
    l.new(co.outputs['Generated'], s.inputs[0]); mp = n.new('ShaderNodeMapRange'); mp.inputs[1].default_value = -1; l.new(s.outputs[2], mp.inputs[0]); l.new(mp.outputs[0], m.inputs[0]); l.new(m.outputs[0], bg.inputs[0])
    c = L['sky']; m.color_ramp.elements[0].position = .47; m.color_ramp.elements[0].color = (c[0] * .16, c[1] * .2, c[2] * .19, 1); m.color_ramp.elements[1].position = .52; m.color_ramp.elements[1].color = (*c, 1)
    bg.inputs[1].default_value = L['sky_k']
    if L['sun']: c, k, (nx, up, ws) = L['sun']; lamp('SUN', nx * 50, -ws * 50, up * 50, k, c, aim=(0, 0, 0))
    for x, y, sx, sy in ((6.7, -.1, 12, 7), (22, -.2, 17, 8.4)):          # tell the renderer where the daylight comes in
        d = bpy.data.lights.new('portal', 'AREA'); d.shape = 'RECTANGLE'; d.size = sx * FT; d.size_y = sy * FT; d.cycles.is_portal = True
        o = bpy.data.objects.new('portal', d); bpy.context.collection.objects.link(o); o.location = P(x, y, 5); o.rotation_euler = (math.radians(-90), 0, 0)
    k = L['lamps']; warm = (1, .66, .36)
    if k:
        lamp('POINT', 1.0, 4.25, 2.4, 6 * k, warm, .12)
        for u in (4.05, 5.95, 7.95): lamp('SPOT', 2.4, u, 8.7, 26 * k, warm, .08, (.3, u, 5.0), 48)
        lamp('SPOT', 10.4, 5.4, 8.7, 34 * k, warm, .08, (12.7, 5.4, 5), 62); lamp('POINT', 6, 6.5, 8.4, 16 * k, warm, .7)
        for i in range(4): lamp('SPOT', 1.5 + i * 2.26, 10.3, 8.8, 26 * k, warm, .08, (1.5 + i * 2.26, 12.2, 3.6), 66)
        for x in (21.8, 24, 26.2): lamp('POINT', x, 22.8, 5.7, 14 * k, warm, .4)
        lamp('POINT', 28.2, 16.3, 5.5, 17 * k, warm, .4)
        for x, y, a in ((28.5, 15.6, (30.8, 15.6, 5)), (28.5, 7.4, (30.8, 7.4, 5)), (15.5, 13.25, (13.2, 13.25, 5)), (15.5, 6.9, (13.2, 6.9, 5))): lamp('SPOT', x, y, 8.8, 30 * k, warm, .08, a, 60)
        lamp('POINT', 22, 12, 8.6, 26 * k, warm, .8); lamp('POINT', 15.5, 27, 8.5, 16 * k, warm, .4)
        d = lamp('AREA', 25.8, 31, 5.15, 14 * k, warm, .4, (25.8, 31, 0)); d.data.shape = 'RECTANGLE'; d.data.size = 9 * FT; d.data.size_y = .2 * FT
    bpy.context.scene.view_settings.exposure = math.log2(L['ex']) if L['ex'] > 0 else 0

def shoot(v, t, samples):
    s = bpy.context.scene; room, d = VIEWS[v]; cx, cy = CAMS[room]
    c = bpy.data.cameras.new('c'); c.sensor_width = 36; c.lens = 18; c.clip_start = .03; c.shift_y = (HORIZONS[room] - H / 2) / W
    o = bpy.data.objects.new('c', c); s.collection.objects.link(o); o.location = P(cx, cy, EYES[room]); o.rotation_euler = (math.radians(90), 0, math.radians(YAW[d])); s.camera = o
    r = s.render; r.engine = 'CYCLES'; r.resolution_x, r.resolution_y = W, H; r.film_transparent = True; r.image_settings.file_format = 'PNG'; r.image_settings.color_mode = 'RGBA'
    p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'METAL'; p.get_devices()
    for q in p.devices: q.use = q.type == 'METAL'
    y = s.cycles; y.device = 'GPU'; y.samples = samples; y.use_denoising = True; y.max_bounces = 10; y.diffuse_bounces = 6; y.sample_clamp_indirect = 6; y.transparent_max_bounces = 12
    s.view_settings.view_transform = 'AgX'; s.view_settings.look = 'AgX - Medium High Contrast'
    r.filepath = f'{OUT}raw-{v}-{t}.png'; bpy.ops.render.render(write_still=True)

if __name__ == '__main__':
    import json
    a = sys.argv[1:]; vs = list(VIEWS) if a[0] == 'all' else a[0].split(','); ts = list(LIGHT) if len(a) < 2 or a[1] == 'all' else a[1].split(','); n = int(a[2]) if len(a) > 2 else 256
    bpy.ops.wm.read_factory_settings(use_empty=True); mats(); build(); os.makedirs(OUT, exist_ok=True)
    json.dump(PICS, open(OUT + 'pictures.json', 'w'))
    keep = set(bpy.data.objects)
    for t in ts:
        for o in [o for o in bpy.data.objects if o not in keep]: bpy.data.objects.remove(o)
        light(t)
        for v in vs: shoot(v, t, n); print('DONE', v, t, flush=True)
