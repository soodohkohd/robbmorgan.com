#!/usr/bin/env python3
"""rooms/<view>-dull-<afternoon|evening>.webp: every room under a GREY sky by day (rain, storm, fog). ONE APARTMENT, ONE LIGHT (Robb: walking from the
office into the living room the colours and the light did not line up: sun on the office's walls in the rain, a cold grey living room beyond).
No sun can fall on a wall then, so these are the morning's sunless pictures, turned by the SAME gain in every room to the colour the shade has at
that hour (between the rooms' own: measured where no sun falls), with the hour's lamps left on; the office's sides then meet the desk's own photo
at their shared edge (finish.py meet, deskwood.py), exactly as the sunny ones do. Rerun after anything that changes a room's pictures.
  make-dull.py [view,...]"""
import importlib.util, os, re, sys
import numpy as np
from PIL import Image
H = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, H); P = H + '/../../code/public/rooms/'
q = importlib.util.spec_from_file_location('finish', H + '/finish.py'); F = importlib.util.module_from_spec(q); q.loader.exec_module(F)
GAIN = {'afternoon': (.87, .81, .73), 'evening': (.68, .49, .33)}
LAMPS = {k: eval(v) for k, v in re.findall(r"'([a-z]+-[nesw])': \{ at: (\[\[.*?\]\]),", open(H + '/../../code/src/app/landing/rooms/rooms.data.ts').read())}
op = lambda n: np.asarray(Image.open(P + n + '.webp').convert('RGBA')).astype(float)
def save(a, n): Image.fromarray(a.clip(0, 255).round().astype('uint8')).convert('RGB' if a[..., 3].min() > 254 else 'RGBA').save(P + n + '.webp', 'webp', quality=87, method=6)
VIEWS = [r + '-' + d for r in ('office', 'living', 'music', 'bed', 'kitchen', 'balcony') for d in 'nesw' if r + d != 'officew']
yy, xx = np.mgrid[:1024, :1536]
for v in (sys.argv[1].split(',') if len(sys.argv) > 1 else VIEWS + ['doors', 'plant-1', 'plant-2']):
    for t, g in GAIN.items():
        a = op(v + '-morning'); a[..., :3] *= np.array(g)
        for x, y, w in [l for l in LAMPS.get(v, []) if (v, l[0]) not in (('office-n', 75.3), ('office-n', 92), ('music-n', 45), ('balcony-e', 24.4))]:
            lit = op(f'{v}-{t}')[..., :3]; cx, cy = x * 15.36, F.top(v) + y * 8.66; d = np.hypot(xx - cx, yy - cy) / (w * 15.36 / 2); m = np.clip((2.6 - d) / 1.5, 0, 1); m = (m * m * (3 - 2 * m))[..., None]
            a[..., :3] = np.maximum(a[..., :3], a[..., :3] * (1 - m) + lit * m)
        if v in ('office-n', 'office-s'): z = a[..., :3].copy(); F.deskwood.lay(z, v, t); F.meet(z, v, t); a[..., :3] = z
        if v == 'office-n': z = a[..., :3].copy(); F.globes(z); a[..., :3] = z
        if v in ('music-n', 'office-n'): z = a[..., :3].copy(); F.pendant(z, v, f'living-n-dull-{t}'); v == 'music-n' and F.bedroom_door(z, f'living-n-dull-{t}'); a[..., :3] = z      # (living-n first)
        if v == 'balcony-e':      # (its dining lamp: the living room's own, in that light)
            q = importlib.util.spec_from_file_location('balc', H + '/balcony/build.py'); BA = importlib.util.module_from_spec(q); q.loader.exec_module(BA); z = a[..., :3].copy(); BA.lamp(z, f'dull-{t}'); a[..., :3] = z
        assert np.isfinite(a).all(); save(a, f'{v}-dull-{t}')
    print(v, flush=True)
