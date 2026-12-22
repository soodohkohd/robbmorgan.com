#!/usr/bin/python3
"""The palm clean plate, BAKED INTO the served scenes (Robb, Dec 22 2026: "any masking that can be added to the
background scene image, just bake it in; animation should be on top of the background").

Until now the page laid palm-plate-<time>.webp (the scene with the palm crowns and the three tall trunks painted out,
scene px 1030-1530 x 0-440) over the scene image, and the swaying palm layers over that. A static layer over a static
picture is one layer too many: at a change of scene it had to be dissolved in step with the picture under it, and
whenever it was not, its box showed (a rectangle on the water, a line down its right edge at x 1530).

So, per time of day:
  code/public/desk-palms-<time>.webp   the scene AS IT WAS, palms and all: the TEXTURE the palm layers, the trunk
                                       pieces and the static patches (monitor corner, window post) are cut from;
  code/public/desk-scene-<time>.webp   the same with the plate laid in: the BACKGROUND. No palm crowns or tall
                                       trunks in it; those are drawn by the layers on top, always.
The plates are no longer served: they live in artifacts/palm-plates/ (the input to this script).

Run ONCE after anything that rewrites desk-scene-<time>.webp or the plates. It refuses to run twice on the same scene
(the texture copy must be made from the un-baked scene): delete desk-palms-<time>.webp only if the scene was rebuilt.
CAUTION for the other generators (make-palm-plates, make-palm-frond-covers, make-ocean-flow, make-sky-clouds, ...):
anything that needs the palms must now read desk-palms-<time>.webp (or the originals in artifacts/), not desk-scene.
"""
import os, shutil
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUB = os.path.join(ROOT, 'code', 'public')
for t in ('morning', 'afternoon', 'evening', 'night'):
    scene_p, palms_p = os.path.join(PUB, f'desk-scene-{t}.webp'), os.path.join(PUB, f'desk-palms-{t}.webp')
    if os.path.exists(palms_p):
        print(t, 'already baked (desk-palms exists): skipped'); continue
    shutil.copyfile(scene_p, palms_p)
    scene = Image.open(scene_p).convert('RGB')
    plate = Image.open(os.path.join(ROOT, 'artifacts', 'palm-plates', f'palm-plate-{t}.webp')).convert('RGB')
    scene.paste(plate, (1030, 0))
    scene.save(scene_p, 'webp', quality=90, method=6)
    print(t, 'baked')
