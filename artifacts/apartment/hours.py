"""hours.py <dir>: sky / sea / shore / wood at the shared edge, desk | side, per hour. The side view stands 137 rows lower (level() in rooms.ts)."""
import sys, glob, os
import numpy as np
from PIL import Image
d = sys.argv[1]; Z = []; bad = 0
for f in sorted(glob.glob(d + '/*-desk.png')):
    t = os.path.basename(f)[:4]; a = np.asarray(Image.open(f).convert('RGB')).astype(float); b = np.asarray(Image.open(f.replace('desk', 'side')).convert('RGB')).astype(float)
    a = np.concatenate([np.full((137, 300, 3), 0.), a])[:941]; line = t
    for n, y0, y1 in (('sky', 160, 315), ('sea', 345, 520), ('shore', 575, 618), ('wood', 800, 930)):
        p, q = a[y0:y1, -24:-3].mean((0, 1)), b[y0:y1, 3:24].mean((0, 1)); df = np.abs(p - q).max(); bad += df > 14
        line += f' | {n} {"!!" if df > 14 else "  "}{p.round().astype(int)} {q.round().astype(int)}'
    print(line); Z.append(np.concatenate([a[137:640, -190:], b[137:640, :190]], 1))
print('off by more than 14:', bad); n = 7; h = -(-len(Z) // n); S = Image.new('RGB', (n * 285, h * 380))
for i, z in enumerate(Z): S.paste(Image.fromarray(z.astype('uint8')).resize((280, 371)), (i % n * 285, i // n * 380))
S.save(d + '/hours.png')
