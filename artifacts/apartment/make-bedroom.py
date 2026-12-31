#!/usr/bin/env python3
"""THE BEDROOM's layout, on top of make-rooms.py's apartment: 15 x 15 ft, x 31-46 (north), y 0-15 (east).
West: the ocean window, wide and low-silled, like the office's. East: the bed, its head against the wall, so that one wakes up to the sea; the
closet's door on its right (south), the bath's on its left. North: the dresser. South: the door to the living room, standing open against
the wall (hinged on its west side, as seen from there), a standing globe.
   ../../.venv-blender/bin/python make-bedroom.py [view,...] [samples]   -> renders/raw-bed-<n|e|s|w>-afternoon.png"""
import importlib.util, json, math, os, random, sys
import bpy, bmesh
H = os.path.dirname(os.path.abspath(__file__)); q = importlib.util.spec_from_file_location('rooms', H + '/make-rooms.py'); R = importlib.util.module_from_spec(q); q.loader.exec_module(R)
R.CAMS['bed'] = (38.5, 5.7); R.EYES['bed'] = 4.6; R.HORIZONS['bed'] = 481; R.VIEWS.update({f'bed-{d}': ('bed', d) for d in 'nesw'})
leaf0 = R.leaf
def leaf(x0, y0, x1, y1, m, top=7.4, handle=1):
    if (round(x0, 1), round(y0, 1)) == (30.9, 9.5): x0, y0, x1, y1 = 31.42, 9.45, 31.42, 6.5           # open, back against the wall
    return leaf0(x0, y0, x1, y1, m, top)
R.leaf = leaf
N, E, S = ('y', 45.75, -1), ('x', 14.75, -1), ('y', 31.25, 1)
def soft(x0, y0, z0, x1, y1, z1, m, puff=.12, sub=3, noise=0, seed=1):
    """A box with the corners of something stuffed."""
    o = R.box(x0, y0, z0, x1, y1, z1, m); b = o.modifiers.new('b', 'BEVEL'); b.width = puff * R.FT; b.segments = 5
    s = o.modifiers.new('s', 'SUBSURF'); s.levels = s.render_levels = sub; s.subdivision_type = 'SIMPLE'
    if noise: t = bpy.data.textures.new('n', 'CLOUDS'); t.noise_scale = .35; d = o.modifiers.new('d', 'DISPLACE'); d.texture = t; d.strength = noise * R.FT; d.texture_coords = 'GLOBAL'
    bpy.ops.object.shade_smooth(); return o
def pillow(x, y, z, w, h, t, m, tilt=60):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=64, ring_count=32, radius=1, location=(0, 0, 0)); o = bpy.context.object; o.data.materials.append(m)
    for v in o.data.vertices:
        a, b = v.co.x, v.co.y; k = lambda c: math.copysign(abs(c) ** .42, c); r = max(1e-6, math.hypot(a, b)); f = min(1.0, r ** .8); v.co.x, v.co.y = k(a / r) * f * w / 2 * R.FT, k(b / r) * f * h / 2 * R.FT; v.co.z *= t / 2 * R.FT * (1 - .35 * f)
    bpy.ops.object.shade_smooth(); o.rotation_euler = (math.radians(tilt), 0, 0); o.location = R.P(x, y, z); return o
def tlamp(x, y, z):
    clay = R.mat('clay', (.42, .3, .2), .6); shade = R.mat('shade', (.86, .78, .64), .9, emit=(1, .72, .42), power=.25)
    R.ball(x, y, z + .42, .3, clay); R.cyl(x, y, z, z + .1, .24, clay); R.cyl(x, y, z + .75, z + 1.05, .035, R.BRASS); R.cyl(x, y, z + 1.0, z + 1.75, .46, shade, .35)
def globe(x, y, r=.92, z=2.45):
    WA = R.WALNUT; o = R.ball(x, y, z + .12, r, R.mat('globe', (.62, .46, .27), .4)); m = R.BRASS
    bpy.ops.mesh.primitive_torus_add(major_radius=(r + .07) * R.FT, minor_radius=.035 * R.FT, major_segments=96, location=R.P(x, y, z + .12)); t = bpy.context.object; t.rotation_euler = (math.radians(90), 0, math.radians(35)); t.data.materials.append(m)
    bpy.ops.mesh.primitive_torus_add(major_radius=(r + .27) * R.FT, minor_radius=.17 * R.FT, major_segments=96, location=R.P(x, y, z)); t = bpy.context.object; t.scale = (1, 1, .42); t.data.materials.append(WA)
    for k in range(4): a = math.radians(45 + 90 * k + 12); u, v = x + (r + .2) * math.cos(a), y + (r + .2) * math.sin(a); R.cyl(u, v, .12, z - .04, .085, WA, .115); R.cyl(u, v, 0, .12, .15, WA); R.cyl(u, v, z - .3, z - .24, .125, m)
    R.cyl(x, y, .5, .6, r + .16, WA); R.cyl(x, y, .6, z - r + .14, .09, WA)
def bedroom():
    WA, BL, BR, ST = R.WALNUT, R.BLACK, R.BRASS, R.STEEL; W2 = R.WALL2; LE = R.mat('cognac', (.23, .085, .035), .45)
    LN = R.mat('duvet', tex='rough_linen', size=.6, tint=(1.05, 1.0, .92)); PL = R.mat('pillow', tex='rough_linen', size=.4, tint=(1.1, 1.05, .98)); TH = R.mat('throw', tex='poly_wool_herringbone', size=.35, tint=(.34, .42, .40)); RU = R.mat('cushion', tex='rough_linen', size=.4, tint=(.62, .3, .14))
    R.box(31.3, 0, -.3, 46.3, 15.3, 0, R.FLOOR); R.box(31.3, 0, 9, 46.3, 15.3, 9.4, R.CEIL)
    R.wall('x', 0, 31, 33.2, W2); R.wall('x', 0, 43.7, 46.3, W2); R.box(33.2, -.25, 0, 43.7, .25, 2.2, W2); R.box(33.2, -.25, 8.6, 43.7, .25, 9, W2)
    R.steelwindow(0, 33.2, 43.7, (33.31, 36.75, 40.2, 43.59), 2.2, 8.6); R.box(33.0, .2, 2.1, 43.9, .6, 2.22, WA, .02)
    # the glass shows no more than the live world outside has to give (rooms/outside.ts): a linen shade, raised, over its top; the curtains drawn in at both sides
    for i in range(4): R.box(33.25, .3 + .035 * i, 6.3 + .11 * i, 43.65, .36 + .035 * i, 8.7, LN, .02)
    R.wall('y', 46, -.3, 15.3, W2); R.wall('x', 15, 31, 46.3, W2, [(31.6, 33.7, 0, 7.4), (43.3, 45.4, 0, 7.4)])
    for a, b in ((31.6, 33.7), (43.3, 45.4)): R.casing(E, a, b, 7.4, WA); leaf0(a + .03, 14.92, b - .03, 14.92, WA)
    R.casing(S, 9.5, 12.5, 7.4, WA)
    for f, a, b in ((N, .25, 14.7), (E, 34.0, 43.0), (S, .25, 9.2), (S, 12.8, 14.7)): R.flat(f, 0, 0, 0, 0)(a, b, 0, .42, 0, .05, R.WHITE, .015)
    R.curtain(31.6, 35.5, .8, 5); R.curtain(42.1, 45.4, .8, 9); R.box(31.4, .72, 8.68, 45.6, .8, 8.75, ST)
    # the bed: a low walnut platform, a tall leather headboard with a walnut frame
    x0, x1 = 35.95, 41.05; c = (x0 + x1) / 2
    R.box(x0 - .12, 7.7, .45, x1 + .12, 14.4, .95, WA, .03)
    for x in (x0 + .2, x1 - .5):
        for y in (8.0, 13.9): R.box(x, y, 0, x + .3, y + .3, .45, WA)
    R.box(x0 - .3, 14.4, .3, x1 + .3, 14.72, 4.3, WA, .03)
    for i in range(4): w = (x1 - x0 + .3) / 4; soft(x0 - .15 + i * w + .015, 14.2, 1.0, x0 - .15 + (i + 1) * w - .015, 14.45, 4.15, LE, .09)
    soft(x0, 7.85, .95, x1, 14.25, 1.75, PL, .14); soft(x0 - .16, 7.7, .98, x1 + .16, 12.35, 2.02, LN, .24, 4, .09); soft(x0 - .14, 11.9, 1.6, x1 + .14, 12.8, 2.1, PL, .2, 4, .05)
    soft(x0 - .2, 8.05, 1.0, x1 + .2, 9.75, 2.12, TH, .22, 4, .05)
    for dx in (-1.27, 1.27): pillow(c + dx, 13.75, 2.62, 2.35, 1.7, .95, PL, 66); pillow(c + dx * .96, 13.2, 2.5, 2.2, 1.5, .85, LN, 58)
    pillow(c, 12.75, 2.45, 1.9, 1.15, .7, RU, 55)
    for m in (35.24, 41.76):          # the nightstands: small, clear of both doors as seen from the eye (Robb: they stood in front of them)
        R.box(m - .44, 13.45, .5, m + .44, 14.7, 1.95, WA, .02); R.box(m - .39, 13.42, .62, m + .39, 13.45, 1.2, WA, .01); R.box(m - .39, 13.42, 1.26, m + .39, 13.45, 1.84, WA, .01)
        for z in (1.02, 1.66): R.box(m - .1, 13.37, z, m + .1, 13.42, z + .03, BR)
        for x in (m - .4, m + .3):
            for y in (13.52, 14.5): R.box(x, y, 0, x + .1, y + .1, .5, ST)
        tlamp(m, 14.1, 1.95)
    R.box(41.5, 13.55, 1.95, 41.9, 13.95, 2.04, R.mat('bk1', (.09, .14, .17), .6)); R.box(41.53, 13.58, 2.04, 41.88, 13.93, 2.12, R.mat('bk2', (.45, .36, .24), .6))
    R.picture('over-bed', E, c, 6.35, 3.6, 1.8, WA, .26)
    R.box(33.6, 4.6, 0, 43.4, 12.4, .035, R.RUG2, .01)
    # the dresser, long and low; a round mirror would show the camera: a picture instead
    f, k, a, b = 44.15, 45.7, 3.4, 9.6
    R.box(f, a, .55, k, b, 2.75, WA, .02); R.box(f - .05, a - .05, 2.75, k, b + .05, 2.85, WA, .015)
    for i in range(3):
        for j in range(3): u = a + .08 + i * (b - a - .1) / 3; z = .63 + j * .7; R.box(f - .035, u, z, f, u + (b - a - .1) / 3 - .06, z + .64, WA, .012); R.box(f - .09, u + .78, z + .36, f - .035, u + 1.2, z + .39, BR)
    for y in (a + .3, b - .45):
        for x in (f + .15, k - .3): R.box(x, y, 0, x + .13, y + .13, .55, ST)
    # (no picture here: Robb's world map covers the whole wall, bedroom/wall-map.py)
    R.model('ceramic_vase_01', 44.95, 4.0, 2.85, 0, .9); R.model('wooden_bowl_01', 44.8, 7.4, 2.85, 0, .8); R.model('potted_plant_04', 44.95, 9.05, 2.85, 0, 1.15);
    # the window corner: a standing globe (Robb: instead of a chair), walnut and brass, sepia as the map on the wall
    globe(32.7, 3.75, .8, 2.3); R.picture('south', S, 3.3, 5.45, 1.9, 2.7, ST, .28)
    R.model('potted_plant_01', 44.4, 1.7, 0, 40, 1.15)
if __name__ == '__main__':
    vs = sys.argv[1].split(',') if len(sys.argv) > 1 else ['n', 'e', 's', 'w']; n = int(sys.argv[2]) if len(sys.argv) > 2 else 96
    bpy.ops.wm.read_factory_settings(use_empty=True); R.mats(); R.build(); bedroom(); R.light('afternoon')
    d = bpy.data.lights.new('portal', 'AREA'); d.shape = 'RECTANGLE'; d.size = 10.4 * R.FT; d.size_y = 7 * R.FT; d.energy = 70; d.color = (1, .95, .88); o = bpy.data.objects.new('portal', d); bpy.context.collection.objects.link(o); o.location = R.P(38.45, -.4, 5.1); o.rotation_euler = (math.radians(-90), 0, 0); o.visible_camera = False
    R.lamp('POINT', 38.5, 6, 8.4, 30, (1, .85, .7), .8)
    json.dump({k: v for k, v in R.PICS.items() if k in ('over-bed', 'south')}, open(R.OUT + 'pictures-bed.json', 'w'))
    for v in vs: R.shoot(v if '-' in v else 'bed-' + v, 'afternoon', n); print('DONE', v, flush=True)
