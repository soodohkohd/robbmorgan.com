#!/usr/bin/env python3
"""THE BALCONY one can walk out on (Robb: "the entire shore line as if i am standing by the rail - not from the living room"): its layout, on top of
make-rooms.py's apartment and make-kitchen-room.py's kitchen. One stands two feet behind the rail, on the living room's own middle line, so what is far
away stays exactly where it was. West: over the rail, the whole bay. North and south: along the rail to the end walls. East: in through the open doors.
   ../../.venv-blender/bin/python make-balcony.py [view,...] [samples]   -> renders/raw-balcony-<n|e|s|w>-afternoon.png  (see-through where it is outdoors)"""
import importlib.util, os, sys
import bpy
H = os.path.dirname(os.path.abspath(__file__))
q = importlib.util.spec_from_file_location('kitchen', H + '/make-kitchen-room.py'); K = importlib.util.module_from_spec(q); q.loader.exec_module(K); R = K.R
AT = (21.0, 2.2); R.CAMS['balcony'] = AT; R.EYES['balcony'] = 4.6; R.HORIZONS['balcony'] = 481; R.VIEWS.update({f'balcony-{d}': ('balcony', d) for d in 'nesw'})
def balcony():
    # the doors stand open: the two sliding panels behind the fixed panes (their posts at 17.8 and 26.2 are there already; the meeting post in the middle goes)
    for o in list(bpy.data.objects):
        if o.type != 'MESH' or o.data.materials[:1] != [R.STEEL]: continue
        x, y = o.location.x / R.FT, -o.location.y / R.FT
        if abs(x - 22) < .05 and abs(y - 5) < .3: bpy.data.objects.remove(o)
    for a, b in ((13.75, 17.95), (26.05, 30.25)):
        for x in (a, b): R.box(x - .09, 5.24, .1, x + .09, 5.4, 8.5, R.STEEL, .01)
        for z in (.1, 8.35): R.box(a, 5.24, z, b, 5.4, z + .15, R.STEEL, .01)
    # what grows in the two pots
    R.model('potted_plant_02', 15.1, 1.5, .55, 150, .95); R.model('potted_plant_01', 18.5, 1.67, .85, 0, .62)
if __name__ == '__main__':
    vs = sys.argv[1].split(',') if len(sys.argv) > 1 else ['w', 'n', 's', 'e']; n = int(sys.argv[2]) if len(sys.argv) > 2 else 96
    K.scene(); balcony(); R.lamp('POINT', 22, 12, 8.4, 40, (1, .86, .7), .9)
    for v in vs: R.shoot('balcony-' + v, 'afternoon', n); print('DONE', v, flush=True)
