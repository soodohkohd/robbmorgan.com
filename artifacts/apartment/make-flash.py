#!/usr/bin/env python3
"""rooms/flash-<view>.webp: what ONE LIGHTNING STRIKE adds to each room view (Robb: flashes should show on the things in it).
Lit in the 3D model the rooms were built from: a hard cool light through the real windows, everything plain white, so the
picture is only how much of the strike falls where, with its shadows. That is laid on the photograph's own surfaces.
   make-flash.py render [view,...]     Blender -> renders/flash-<view>.png
   make-flash.py finish                -> code/public/rooms/   (needs scipy)"""
import importlib.util, math, os, sys
import numpy as np
H = os.path.dirname(os.path.abspath(__file__)); P = H + '/../../code/public/'
def render(views):
    import bpy
    sp = importlib.util.spec_from_file_location('music', H + '/make-music.py'); M = importlib.util.module_from_spec(sp); sp.loader.exec_module(M); R = M.R
    sp = importlib.util.spec_from_file_location('bedroom', H + '/make-bedroom.py'); B = importlib.util.module_from_spec(sp); sp.loader.exec_module(B)
    sp = importlib.util.spec_from_file_location('kitchen', H + '/make-kitchen-room.py'); K = importlib.util.module_from_spec(sp); sp.loader.exec_module(K)
    sp = importlib.util.spec_from_file_location('balcony', H + '/make-balcony.py'); BA = importlib.util.module_from_spec(sp); sp.loader.exec_module(BA)
    for room in ('office', 'living', 'music', 'bed', 'kitchen', 'balcony'):
        vs = [v for v in views if (v.startswith('bed') or v == 'living-n') == (room == 'bed') and (room == 'bed' or v.startswith(room))]      # (living-n: with the bedroom's door open)
        if not vs: continue
        R = BA.R if room == 'balcony' else K.R if room == 'kitchen' else B.R if room == 'bed' else M.R; bpy.ops.wm.read_factory_settings(use_empty=True); R.DOOR = 6.7 if room == 'office' else 7.4
        if room == 'kitchen': K.scene(light=False); [bpy.data.objects.remove(o) for o in list(bpy.data.objects) if o.type == 'LIGHT']
        elif room == 'balcony': BA.K.scene(light=False); BA.balcony(); [bpy.data.objects.remove(o) for o in list(bpy.data.objects) if o.type == 'LIGHT']
        else: R.mats(); R.build(); (B.bedroom if room == 'bed' else M.music)()
        s = bpy.context.scene
        w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (0, 0, 0, 1)
        m = bpy.data.materials.new('plain'); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (.6, .6, .6, 1); b.inputs['Roughness'].default_value = .55; s.view_layers[0].material_override = m
        for o in list(bpy.data.objects):
            if o.name.startswith('curtain'): bpy.data.objects.remove(o)
        for x, y, sx, sy, z in ((6.7, -.6, 12, 7, 5), (22, -1.2, 18, 8.4, 4.6), ('south', 18.2, 5.4, 3.1, 6.1), (38.8, -.6, 7.2, 4.1, 4.3)):                       # the lit sky in each window
            d = bpy.data.lights.new('win', 'AREA'); d.shape = 'RECTANGLE'; d.size = sx * R.FT; d.size_y = sy * R.FT; d.energy = 260 * sx * sy / 84; o = bpy.data.objects.new('win', d); s.collection.objects.link(o); o.location = R.P(-.5 if x == 'south' else x, y, z); o.rotation_euler = (0, math.radians(-90), 0) if x == 'south' else (math.radians(-90), 0, 0); o.visible_camera = False
        R.lamp('SUN', -18, -50, 24, 7, (1, 1, 1), aim=(0, 0, 0)).data.angle = math.radians(2.5)          # the bolt itself: low over the sea, off to the left
        for v in vs:
            own, d = R.VIEWS[v]; cx, cy = R.CAMS[own]; c = bpy.data.cameras.new('c'); c.sensor_width = 36; c.lens = 18; c.clip_start = .03; c.shift_y = (R.HORIZONS[own] - R.H / 2) / R.W
            o = bpy.data.objects.new('c', c); s.collection.objects.link(o); o.location = R.P(cx, cy, R.EYES[own]); o.rotation_euler = (math.radians(90), 0, math.radians(R.YAW[d])); s.camera = o
            r = s.render; r.engine = 'CYCLES'; r.resolution_x, r.resolution_y = R.W, R.H; r.film_transparent = True; r.image_settings.file_format = 'PNG'; r.image_settings.color_mode = 'BW'; r.image_settings.color_depth = '16'
            p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'METAL'; p.get_devices()
            for q in p.devices: q.use = q.type == 'METAL'
            y = s.cycles; y.device = 'GPU'; y.samples = 96; y.use_denoising = True; y.max_bounces = 6; s.view_settings.view_transform = 'Raw'; r.filepath = f'{H}/renders/flash-{v}.png'; bpy.ops.render.render(write_still=True); print('DONE', v, flush=True)
def finish(only=None):
    from PIL import Image
    from scipy.ndimage import gaussian_filter as G, uniform_filter as U, white_tophat as T
    def guided(I, p, r, e): mI, mp = U(I, r), U(p, r); c = (U(I * p, r) - mI * mp) / (U(I * I, r) - mI ** 2 + e); return U(c, r) * I + U(mp - c * mI, r)
    def shine(l): return np.clip(T(l, 9) - .035, 0, None) * 1.7 + np.clip(T(l, 25) - .1, 0, None) * .5      # small bright things only: chrome, glaze, creases of leather (no halos)
    for v, xmas in [(v, 0) for v in ('office-s', 'office-n', 'office-e', 'living-n', 'living-e', 'living-s', 'living-w', 'music-n', 'music-e', 'music-s', 'music-w', 'bed-n', 'bed-e', 'bed-s', 'bed-w', 'kitchen-n', 'kitchen-e', 'kitchen-s', 'kitchen-w', 'balcony-w', 'balcony-n', 'balcony-s', 'balcony-e')] + [('living-e', 1), ('office-n', 1), ('kitchen-w', 1), ('balcony-e', 1)]:
        if only and v not in only: continue
        im = Image.open(f'{P}rooms/{v}-{"xmas-" * xmas}morning.webp').convert('RGBA')      # (with the Christmas things on the island: they catch the strike themselves, or the bottles behind flash THROUGH them)
        a = np.asarray(im).astype(float) / 255; ph, al = a[..., :3], a[..., 3]; lum = ph @ [.3, .59, .11]
        f = np.asarray(Image.open(f'{H}/renders/flash-{v}.png')).astype(float) / 65535; f = np.asarray(Image.fromarray(f.astype('float32'), 'F').resize((1536, 1024), Image.LANCZOS)).astype(float); f = np.clip(f, 0, None)
        if v == 'bed-e': sp = importlib.util.spec_from_file_location('doors', H + '/bedroom/doors.py'); DO = importlib.util.module_from_spec(sp); sp.loader.exec_module(DO); f = DO.widen(f)      # (the model's doors are the narrow ones)
        # the light snapped to the PHOTOGRAPH's own edges (guided filter): its things stand a pixel or two off the model's
        q = .55 * guided(lum, f, 13, .0009) + .45 * G(f, 1.6); q = np.clip(q, 0, None); q = q / np.percentile(q, 93); q = q / (1 + .32 * q) * 1.32
        if xmas:
            m = np.clip(np.asarray(Image.open(f'{H}/renders/xmas-{v}.png')) / 255, 0, 1); m = np.where(np.arange(1024)[:, None] < {'living-e': 560, 'office-n': 372}.get(v, 1024), m, 0); q = q * (1 - m) + m * 1.05 * np.median({'living-e': q[440:540, 300:800], 'office-n': q[300:365, 1290:1400], 'balcony-e': q[494:499, 560:640]}.get(v, q[730:900, 200:1300]))
        if v == 'bed-s':      # (the globe: its map turns, so the strike lights bare paper there, never a land that has gone round. make-globe.py)
            sp = importlib.util.spec_from_file_location('globe', H + '/make-globe.py'); GL = importlib.util.module_from_spec(sp); sp.loader.exec_module(GL); x0, y0, w_, h_ = GL.BOX; g = GL.mask()[..., None]; ball = np.asarray(Image.open(f'{P}rooms/globe-morning.webp').convert('RGB').resize((w_, h_), Image.LANCZOS)) / 255; ph = ph.copy(); ph[y0:y0 + h_, x0:x0 + w_] = ph[y0:y0 + h_, x0:x0 + w_] * (1 - g) + ball * .72 * g; lum = ph @ [.3, .59, .11]
        base = np.clip(guided(lum, lum, 41, .02), .1, 1); surf = ph * (.42 / base[..., None]) ** .42                   # the photograph's own light evened out, edges kept
        # the certificates: paper does not sparkle (the gaps between the letters were taken for highlights: smudges over the text);
        # the GLASS in front of them does: one soft slanting reflection of the lit window in each
        glint = shine(lum); yy, xx = np.mgrid[:1024, :1536]
        far = lambda b: (67.38 + .24762 * (b[0] - 50), 43.7 + .24762 * (b[1] - 35.1), b[2] * .24762, b[3] * .24762); C = [(24.4, 4.7, 23, 28.6), (52.7, 4.6, 22.7, 28.6), (39.1, 37.6, 20.6, 30.5)]       # (HANG in finish.py)
        if v == 'living-e':      # (the tiles between bottles, tap and kettle handle were taken for highlights: a pale box behind them. Only the kettle's own steel shines there, and the Christmas things)
            box = np.clip(np.minimum.reduce([xx - 366, 744 - xx, yy - 408, 506 - yy]) / 3, 0, 1); kettle = np.clip(1.6 - np.hypot((xx - 677) / 15, (yy - 495) / 14), 0, .6) / .6
            own = np.asarray(Image.open(f'{H}/renders/xmas-{v}.png')) / 255 if xmas else 0; glint *= 1 - box * (1 - np.maximum(kettle, own))
        if v == 'living-s': glint[340:558, 896:1092] = 0      # (the far wall: strips between dark frames and leaves were taken for highlights; only the certificates' glass sparkles there)
        for bx in C if v == 'office-s' else [far(c) for c in C] if v == 'living-s' else []:
            x0, y0, w, h = bx[0] * 15.36, (32 if v == 'office-s' else 79) + bx[1] * 8.66, bx[2] * 15.36, bx[3] * 8.66; e = w * .045; ins = np.clip(np.minimum.reduce([xx - x0 - e, x0 + w - e - xx, yy - y0 - e, y0 + h - e - yy]) / 1.5, 0, 1)
            if v == 'office-s': ins = ins * (1 - np.clip((lum < .42) & (xx > 790) & (yy > 545), 0, 1))                   # (not over the lamp)
            if v == 'living-s': ins = ins * (xx < 1089) * (1 - ((xx > 1054) & (yy > 508)))                                 # (behind the door frame, and not over the lamp)
            u = (xx - x0) / w + .32 * (yy - y0) / h; band = np.exp(-((u - .80) / .13) ** 2) + .5 * np.exp(-((u - 1.06) / .05) ** 2); glint = glint * (1 - ins) + .17 * band * ins
        # (the map is paper: it does not sparkle between its letters)
        if v == 'bed-n':
            sp = importlib.util.spec_from_file_location('wm', H + '/bedroom/wall-map.py'); WM = importlib.util.module_from_spec(sp); sp.loader.exec_module(WM); glint *= .04 + .96 * WM.front(WM.op('bed-n-afternoon.png'))
        for w, x0, x1, y0, y1 in (('bed-e', 0, 113, 0, 960), ('living-n', 578, 803, 306, 470)):
            if v == w: glint[y0:y1, x0:x1] *= .04
        if v == 'bed-w': side = np.clip(np.maximum(276 - np.arange(1536), np.arange(1536) - 1330) / 6, 0, 1)[None]; q = q * (1 - side) + side * (.62 + .25 * (lum - G(lum, 30)) * 4).clip(.3, 1)      # (the curtains, lit from behind by the strike)
        out = (surf * .78 * (q ** 1.25)[..., None] + glint[..., None] * (.25 + q[..., None])) * np.array([.80, .90, 1.10])
        out = 1 - np.exp(-1.25 * out); out *= np.where(al > .5, 1, al)[..., None] if v in ('living-w', 'bed-w', 'kitchen-w', 'balcony-w', 'balcony-n', 'balcony-s') else 1
        Image.fromarray((out * 255).clip(0, 255).astype('uint8')).save(f'{P}rooms/flash-{v}{"-xmas" * xmas}.webp', 'webp', quality=82, method=6); print(v, round(float(q.mean()), 2), os.path.getsize(f'{P}rooms/flash-{v}{"-xmas" * xmas}.webp') // 1024, 'KB')
def desk():
    """The desk's own picture has no model: lit from the window behind it, so what flares is the desk top, falling off toward the
    viewer, everything that shines, and the sheer curtain, which the strike lights from outside."""
    from PIL import Image
    from scipy.ndimage import gaussian_filter as G, white_tophat as T
    ph = np.asarray(Image.open(P + 'desk-palms-afternoon.webp').convert('RGB')).astype(float) / 255; lum = ph @ [.3, .59, .11]; y, x = np.mgrid[:941, :1670]
    m = Image.open(P + 'glass/wet-afternoon.png'); m = (m.split()[-1] if m.mode in ('RGBA', 'LA') else m.convert('L')).resize((1670, 941)); room = 1 - np.clip(np.asarray(m) / 255 * 1.3, 0, 1); c = np.zeros((941, 1670)); c[:510, :330] = np.asarray(Image.open(P + 'glass/curtain-storm-afternoon.webp').convert('RGBA'))[..., 3] / 255
    screen = np.clip(np.minimum.reduce([x - 575, 1070 - x, 440 - y, y - 135]) / 6, 0, 1); fall = np.clip(1.15 - (y - 480) / 520, .12, 1) * np.where(y < 480, .5, 1)
    out = (ph * (.5 * fall)[..., None] + (np.clip(T(lum, 9) - .03, 0, None) * 2 * (.4 + fall))[..., None]) * (room * (1 - c) * (1 - screen))[..., None] + ph * (c * .4)[..., None]
    out = 1 - np.exp(-1.25 * out * np.array([.80, .90, 1.10])); Image.fromarray((out * 255).clip(0, 255).astype('uint8')).save(P + 'rooms/flash-desk.webp', 'webp', quality=82, method=6)
if __name__ == '__main__':
    A = ['office-s', 'office-n', 'office-e', 'living-n', 'living-e', 'living-s', 'living-w']
    render(sys.argv[2].split(',') if len(sys.argv) > 2 else A) if sys.argv[1] == 'render' else (finish(sys.argv[2].split(',') if len(sys.argv) > 2 else None), len(sys.argv) > 2 or desk())
