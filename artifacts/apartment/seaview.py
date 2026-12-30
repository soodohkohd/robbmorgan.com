"""The window beside the desk (office-n) shows the SAME sky and sea as the desk scene does at its right edge (Robb): colours
row by row from what is really on screen there (live-edge.cjs; the live sky and sea are not the photo's), the horizon on
the same row, the surf as soft. Only the picture's own waves, palms and glitter are kept, as light and dark round that."""
import glob, os
import numpy as np
from PIL import Image
from deskwood import blur
HERE = os.path.dirname(os.path.abspath(__file__)); F, EYE, SKYROW, TOP = 835, 1.56, 193, 172
PANE = 272                                   # the glass ends here (of 1670): the window's black frame
FAR = {'night': .35}         # what is left of it at the frame: the moon's and the sun's glow is local
def ease(z, s): return blur(np.repeat(z[:, None], 2, 1), s)[:, 0]
def zones(z):
    """Smooth down the rows, but never across the horizon or into the shore's green."""
    return np.concatenate([ease(z[:SKYROW], 9), ease(z[SKYROW:418], 7), ease(z[418:], 9)])
def lay(a, raw, t):
    """a: 1536 x 1024 office-n picture, changed in place; raw: the same before its edge was eased (finish.py `meet`)."""
    H, W = a.shape[:2]; k = 1670 / W; big = np.asarray(Image.fromarray(raw.clip(0, 255).astype('uint8')).resize((1670, 1113), Image.LANCZOS)).astype(float)
    live = np.median([np.asarray(Image.open(f).convert('RGB')).astype(float)[:, -26:-2] for f in sorted(glob.glob(f'{HERE}/edge/{t}-*.png'))], 0).mean(1)
    pic = big[TOP:TOP + 505, :PANE + 8].copy(); g = blur(pic.mean(2)[150:235, 4:200].mean(1)[:, None].repeat(2, 1), 1)[:, 0]
    at = 150 + int(np.abs(np.diff(g))[15:70].argmax()) + 16; off = at - SKYROW                       # the picture's own horizon
    if off: y = np.arange(505); src = (y + off * np.clip((430 - y) / 120, 0, 1)).round().astype(int).clip(0, 504); pic = pic[src]
    print(f'  office-n {t}: horizon was {off:+d} rows off')
    pic = blur(pic, .9); seam = zones(pic[:, 2:34].mean(1)); want = zones(live[:505])
    # sky and sea: the live colour, lighter and darker as the picture's own waves are (per channel the glitter went yellow)
    l = pic.mean(2, keepdims=True); water = want[:, None] * ((l + 6) / (seam.mean(1)[:, None, None] + 6)).clip(.2, 3) ** {'evening': .5, 'morning': 1}.get(t, .7)
    shore = want[:, None] * ((pic + 6) / (seam[:, None] + 6)).clip(.2, 3) ** .9
    y = np.clip((np.arange(505) - 405) / 26, 0, 1)[:, None, None]; new = water * (1 - y) + shore * y
    x = np.arange(pic.shape[1]); w = np.clip(x / PANE, 0, 1); w = 1 - (1 - FAR.get(t, 1)) * w * w * (3 - 2 * w); new = new * w[None, :, None] + pic * (1 - w[None, :, None])
    if t == 'evening':
        # The edge the two share is the hottest part of the sun's glow. Carried over the whole window it made a golden sea
        # beside a copper one (Robb). The glow falls away from the edge here exactly as it does in the desk's own window
        # (its columns, mirrored, softened), and the picture's own sun path is levelled out: there is one sun, at the edge.
        lv = np.median([np.asarray(Image.open(f).convert('RGB')).astype(float) for f in sorted(glob.glob(f'{HERE}/edge/{t}-*.png'))], 0)[:505]
        cols = lv[:, 70:298][:, ::-1].copy()                                                         # from the edge back to the post's right side
        cols[:SKYROW + 22, 165:] = cols[:SKYROW + 22, 140:165].mean(1)[:, None]                         # (but not the palm beside the post)
        def soft(z):                                                                               # along the rows only as far as `zones` allows, across them wide
            z = np.stack([np.concatenate([blur(q[:, :, None], 11)[:, :, 0] for q in (z[:SKYROW, :, c], z[SKYROW:418, :, c], z[418:, :, c])]) for c in range(3)], -1); return z
        field = soft(cols); n = pic.shape[1]; field = np.concatenate([field, np.repeat(field[:, -12:].mean(1)[:, None], max(0, n - field.shape[1]), 1)], 1)[:, :n]
        l = pic.mean(2, keepdims=True); low = np.concatenate([blur(q, 16) for q in (l[:SKYROW], l[SKYROW:418], l[418:])]); wave = ((l + 6) / (low + 6)).clip(.4, 2.2) ** .85
        shore = field * ((pic + 6) / (seam[:, None] + 6)).clip(.2, 3) ** .9; new = field * wave * (1 - y) + shore * y
    top = np.maximum(new.max(2, keepdims=True), 1); new = new * np.where(top > 251, (251 + (top - 251) * .1) / top, 1)
    c = want / np.maximum(zones(new[:, 2:26].mean(1)), 1); fall = np.clip(1 - (x - 24) / 90, 0, 1)                # exactly the desk's at the edge itself
    new = np.minimum(new * (1 + (c[:, None] - 1) * (fall * fall * (3 - 2 * fall))[None, :, None]), 253)
    # upward, over the rows only a turn shows: the sky carried on
    out = big.copy(); out[TOP:TOP + 505, :PANE + 8] = new; up = big[:TOP, :PANE + 8]; f = (new[:6].mean(0) + 4) / (up[-6:].mean(0) + 4); out[:TOP, :PANE + 8] = up * blur(f[None].repeat(2, 0), 6)[:1]
    yy, xx = np.mgrid[0:1113, 0:1670]; A = F * EYE / np.maximum(yy + .5 - 365, .01); O = (F - xx - .5) * A / F
    m = np.clip((PANE - xx) / 2, 0, 1) * np.clip((O - 4.235) / (A / F * 1.5), 0, 1); m = m[..., None]
    out = big * 0 + out; s = np.asarray(Image.fromarray(out.clip(0, 255).astype('uint8')).resize((W, H), Image.LANCZOS)).astype(float)
    mm = np.asarray(Image.fromarray((m[..., 0] * 255).astype('uint8')).resize((W, H), Image.LANCZOS)).astype(float)[..., None] / 255
    a[:] = a * (1 - mm) + s * mm
