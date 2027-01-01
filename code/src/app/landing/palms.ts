import type { PalmLightGroup } from './palm-lights/palm-lights';
import { PALM_LIGHTS } from './palm-lights/palm-lights.data';
import { ATLAS } from './palm-atlas.data';

/* THE DESK'S PALMS: where they stand, how their crowns are cut into branches and their trunks into pieces, and how each piece moves.
 *
 * THE PIECES ARE CUT ONCE, NOT ON EVERY FRAME (Robb, Dec 31 2026: his iPad lagged and grew hot). Each branch used to be the whole crown behind a CSS mask
 * (its wedge, the fronds, the crown's outline): over 100 moving masks, which a graphics chip has to work out anew for every frame. They were nine tenths of what the desk cost.
 * Now each piece is a small picture of its own in one sheet per time of day (public/palms/<time>.webp), and only its place and turn change. The very same rules cut
 * them (artifacts/make-palm-atlas.cjs, which renders the wedges and masks below in a browser and writes the sheets and palm-atlas.data.ts).
 * RERUN IT when a crown, trunk, wedge or palm picture changes. Never put a mask, clip-path or filter on anything that moves here. */
/** One swinging piece of a palm crown: a wedge of the crown layer (`clip`
 *  is its mask, a conic gradient around the crown's hub), which rocks around the hub on its
 *  own period. (Robb: each branch must move on its own, not the whole palm
 *  as one piece.) */
export interface PalmBranch { clip: string; soft: string; hub: string; dur: string; delay: string; amp: string; lean: string; fdur: string; fdelay: string; famp: string; }

/** The crown layers' boxes (scene px: x, y, w, h; as in landing.scss), the
 *  hub the fronds fan out from (scene px) and how many wedges to cut. 3a and
 *  3b are ONE palm either side of the mullion: same hub, same wedges, same
 *  timing, so a frond that crosses the frame moves as one. */
export const PALM_CROWNS: Record<string, { box: [number, number, number, number]; hub: [number, number]; n: number; seed: number }> = {
  '1': { box: [1043.75, 0.94, 167, 168.44], hub: [1128, 92], n: 10, seed: 1 },
  '2': { box: [1207.41, 13.17, 150.3, 170.32], hub: [1277, 106], n: 10, seed: 2 },
  '3a': { box: [1322.64, 97.86, 72.48, 144.91], hub: [1374, 182], n: 8, seed: 3 },
  '3b': { box: [1393.83, 89.4, 72.43, 126.09], hub: [1374, 182], n: 8, seed: 3 },
  '4': { box: [1157.31, 303, 76.82, 74.34], hub: [1197, 341], n: 6, seed: 4 },
  '5': { box: [1259.18, 357.58, 50.1, 57.4], hub: [1283, 388], n: 6, seed: 5 },
};

function palmBranches(key: string): PalmBranch[] {
  const { box: [x, y, w, h], hub: [hx, hy], n, seed } = PALM_CROWNS[key];
  // a small fixed-seed generator: the same crown always gets the same motion
  let r = seed * 9301 + 49297;
  const rnd = () => (r = (r * 233280 + 12345) % 2147483647) / 2147483647;
  const pct = (px: number, py: number) => `${((px - x) / w * 100).toFixed(2)}% ${((py - y) / h * 100).toFixed(2)}%`;
  const span = 360 / n;
  // The LAST wedge (on top of both neighbours, both edges feathered) is
  // centred on the TRUNK (hub -> trunk top; straight down for the two small
  // palms) and does not rock: it holds the top of the trunk and the skirt
  // hanging round it. Rocked (and in wind blown) like the others, it swung
  // the trunk's top away from the trunk below: a visible split (rejected).
  const tr = PALM_TRUNKS[key[0]]?.pts[0];
  const down = tr ? Math.atan2(tr[1] - hy, tr[0] - hx) * 180 / Math.PI : 90;
  const first = down - span / 2 - (n - 1) * span;
  // NO visible breaks between branches (Robb): the wedges OVERLAP their
  // neighbours by OV degrees, so two branches swinging apart never open a
  // gap onto the sky, and where one lies on top of another its edge is
  // FEATHERED over F degrees, so the two blend instead of meeting at a line.
  // Stacking order is DOM order: branch i lies on top of branch i-1, and the
  // last also on top of the first. The edge that is on top is the feathered
  // one; the edge underneath is hard but reaches well in under its neighbour.
  const OV = 20, F = 10;   // (14 was enough for a pixel or two of motion; the branches now toss much further apart)
  const out: PalmBranch[] = [];
  for (let i = 0; i < n; i++) {
    const a0 = first + i * span, last = i === n - 1;
    const lowOnTop = i > 0, highOnTop = last;               // which of its edges sit on top of a neighbour
    const start = a0 - OV, len = span + 2 * OV;
    const stops = [
      lowOnTop ? `transparent 0deg, #000 ${F}deg` : '#000 0deg',
      highOnTop ? `#000 ${len - F}deg, transparent ${len}deg` : `#000 ${len}deg, transparent ${len}deg`,
    ];
    const from = `conic-gradient(from ${(start + 90).toFixed(1)}deg at ${pct(hx, hy)}, `;
    out.push({
      // CSS conic angles run clockwise from 12 o'clock; ours from 3 o'clock
      clip: from + stops.join(', ') + ')',
      // for the FROND COVERS: both edges feathered. A cover is see-through
      // between its fronds, so a hard edge lying under the next branch
      // showed through that branch's sky gaps as a straight line once the
      // two fluttered apart; fading out there only reveals the crown below.
      soft: from + `transparent 0deg, #000 ${F}deg, #000 ${len - F}deg, transparent ${len}deg)`,
      hub: pct(hx, hy),
      dur: (5.2 + rnd() * 4.2).toFixed(2) + 's',      // slow; every branch its own period
      delay: (-rnd() * 9).toFixed(2) + 's',
      amp: last ? '0deg' : ((rnd() < 0.5 ? -1 : 1) * (1.2 + rnd() * 1.4)).toFixed(2) + 'deg',   // clearly visible even on a calm day (Robb: independent in EVERY weather)
      // which way this branch must turn for its TIP to go right (downwind):
      // +1 for one pointing straight up, -1 straight down, 0 for one that
      // already points along the wind. Wind and storm lean every branch by
      // this much of --blow, so the whole crown streams left -> right.
      lean: last ? '0' : (-Math.sin((a0 + span / 2) * Math.PI / 180)).toFixed(2),
      // a second, quicker FLUTTER on top (wind / storm only; styles.scss):
      // its own period, unrelated to the sway's, so no branch ever repeats
      fdur: (1.1 + rnd() * 1.3).toFixed(2) + 's',
      fdelay: (-rnd() * 5).toFixed(2) + 's',
      famp: last ? '0' : ((rnd() < 0.5 ? -1 : 1) * (0.55 + rnd() * 0.75)).toFixed(2),
    });
  }
  return out;
}
/* ---------- bending trunks ----------
   The three tall trunks sway too, and BEND: almost still at the ground,
   leaning more and more toward the top, with the crown riding on the tip.
   A trunk is a stack of short segments (pieces of the scene image cut along
   the traced centerline). Segment k turns a little further than the one
   below it and is shifted sideways by how far the joint under it has
   travelled; both are small and proportional to the same sway, so each
   segment runs the crown's own `palm-sway` animation with its own --sway
   (turn) and --tx (shift): flat siblings, no nesting, compositor only.
   The clean plate has the trunks painted out (make-palm-plates.py). */
export interface TrunkSeg { box: string[]; bg: string; clip: string; silClip: string; origin: string; hinge: readonly [number, number]; sway: string; tx: string; }

/** Centerlines (scene px, top -> bottom; as in palm-trunk-lights.ts), each
 *  palm's crown sway (deg, as in landing.scss) and its calm period / offset. */
export const PALM_TRUNKS: Record<string, { pts: [number, number][]; sway: number; dur: string; delay: string }> = {
  '1': { pts: [[1124, 172], [1121, 210], [1116.5, 250], [1111.5, 300], [1103.5, 352], [1102, 360]], sway: 2.4, dur: '6s', delay: '0s' },
  '2': { pts: [[1276.5, 186], [1272, 220], [1265.5, 260], [1261, 300], [1257, 340], [1255, 360], [1254, 380], [1252, 410], [1251, 432]], sway: 2.0, dur: '7.2s', delay: '-2.6s' },
  '3': { pts: [[1374, 248], [1371, 260], [1367.5, 280], [1363, 300], [1359, 320], [1355.5, 340], [1351.5, 360], [1347, 380], [1343, 400], [1341, 412]], sway: 1.7, dur: '5.6s', delay: '-4.1s' },
};
const SIL_HALF = 4.6;
const TRUNK_SEGS = 9, TRUNK_HALF = 10;
export const CQW = 100 / 1670;

function palmTrunk(key: string): { segs: TrunkSeg[]; top: string; pivot: [number, number] } {
  const { pts, sway } = PALM_TRUNKS[key];
  // (2 px below where the plate's fill ends: flush with it, a pale hairline showed across the trunk's foot)
  // (and 16 px up INTO the crown, under it: stopping at the crown's foot left a hard-cut trunk top below palm 3's skirt)
  const yTop = pts[0][1] - 16, yBot = pts[pts.length - 1][1] + 2;
  const cx = (y: number) => {
    if (y <= pts[0][1]) return pts[0][0] + (pts[1][0] - pts[0][0]) * (y - pts[0][1]) / (pts[1][1] - pts[0][1]);
    for (let k = 1; k < pts.length; k++) {
      if (y <= pts[k][1]) return pts[k - 1][0] + (pts[k][0] - pts[k - 1][0]) * (y - pts[k - 1][1]) / (pts[k][1] - pts[k - 1][1]);
    }
    return pts[pts.length - 1][0];
  };
  // palm 3 stands right against the window post (its left edge leans:
  // 1383 at the top of the scene, 1375 at y 507): the segment stops short
  // of it, or it carries post pixels out with it as it sways
  const rx = (y: number) => key === '3' ? Math.min(cx(y) + TRUNK_HALF, 1382.5 - 8 * y / 507) : cx(y) + TRUNK_HALF;
  const h = (yBot - yTop) / TRUNK_SEGS;
  const segs: TrunkSeg[] = [];
  let shift = 0, top = 0, pivot: [number, number] = [0, 0];
  // (shift:) how far the joint under this segment has moved (px per unit sway)
  for (let k = 0; k < TRUNK_SEGS; k++) {
    // (5 px up under the next one. It was 1.5: enough while the scene underneath still had its own trunks, but the
    //  background has none now, and where two leaning pieces part by a fraction of a pixel a pale line of water showed
    //  across the trunk at the joint. Robb's red circles, Dec 22 2026.)
    const yb = yBot - k * h, yt = yb - h - 5;
    // it bends more the higher it goes: the turn grows with the SQUARE of the height
    const turn = sway * ((k + 1) / TRUNK_SEGS) ** 2;
    const xs = [cx(yb), cx(yt)];
    const x0 = Math.min(...xs) - TRUNK_HALF, x1 = Math.max(...xs) + TRUNK_HALF;
    const w = x1 - x0, ht = yb - yt;
    const pc = (x: number, y: number) => `${((x - x0) / w * 100).toFixed(1)}% ${((y - yt) / ht * 100).toFixed(1)}%`;
    segs.push({
      box: [x0, yt, w, ht].map(v => (v * CQW).toFixed(3) + 'cqw'),
      bg: `${(-x0 * CQW).toFixed(3)}cqw ${(-yt * CQW).toFixed(3)}cqw`,
      clip: `polygon(${pc(cx(yt) - TRUNK_HALF, yt)}, ${pc(rx(yt), yt)}, ${pc(rx(yb), yb)}, ${pc(cx(yb) - TRUNK_HALF, yb)})`,
      // (the trunk ALONE, +-SIL_HALF px: the lightning silhouette copy, which must not black out the strips of sky / sea beside it)
      silClip: `polygon(${pc(cx(yt + 4.5) - SIL_HALF, yt + 4.5)}, ${pc(Math.min(cx(yt + 4.5) + SIL_HALF, rx(yt + 4.5)), yt + 4.5)}, ${pc(Math.min(cx(yb) + SIL_HALF, rx(yb)), yb)}, ${pc(cx(yb) - SIL_HALF, yb)})`,
      origin: pc(cx(yb), yb), hinge: [cx(yb), yb],
      sway: turn.toFixed(3) + 'deg',
      tx: (shift * CQW).toFixed(4) + 'cqw',
    });
    top = shift; pivot = [cx(yb), yb];               // the top segment's own shift and hinge
    shift += h * turn * Math.PI / 180;                 // this segment's lean carries everything above it
  }
  return { segs, top: (top * CQW).toFixed(4) + 'cqw', pivot };
}
export const TRUNKS_BUILT = Object.fromEntries(Object.keys(PALM_TRUNKS).map(k => [k, palmTrunk(k)]));
/** The crown is RIGID with its trunk's top segment: same hinge, same shift,
 *  same turn, so the two can never part (hinged at its own box's foot, a
 *  step showed where trunk met crown). The two small palms hinge where
 *  their (still) trunk leaves the crown box. */
export const CROWN_ORIGIN: Record<string, string> = Object.fromEntries(Object.entries(PALM_CROWNS).map(([k, { box: [x, y, w, h], hub }]) => {
  const [px, py] = TRUNKS_BUILT[k[0]]?.pivot ?? [hub[0], y + h];
  return [k, `${((px - x) / w * 100).toFixed(2)}% ${((py - y) / h * 100).toFixed(2)}%`];
}));
/** How far each crown layer rides sideways with that segment (per unit sway). */
export const CROWN_TX: Record<string, string> = { '1': TRUNKS_BUILT['1'].top, '2': TRUNKS_BUILT['2'].top, '3a': TRUNKS_BUILT['3'].top, '3b': TRUNKS_BUILT['3'].top, '4': '0cqw', '5': '0cqw' };

export const PALM_BRANCHES: Record<string, PalmBranch[]> = Object.fromEntries(Object.keys(PALM_CROWNS).map(k => [k, palmBranches(k)]));

/** The December crown bulbs, grouped by the BRANCH each one sits on (the
 *  wedge its angle from the hub falls in), so the lights toss with their own
 *  frond instead of riding the crown as one rigid sheet. */
function palmLightGroups(key: string): PalmLightGroup[] {
  const { box: [x, y, w, h], hub: [hx, hy], n } = PALM_CROWNS[key];
  const span = 360 / n, tr = PALM_TRUNKS[key[0]]?.pts[0];
  const down = tr ? Math.atan2(tr[1] - hy, tr[0] - hx) * 180 / Math.PI : 90;
  const first = down - span / 2 - (n - 1) * span;            // as in palmBranches()
  const groups: PalmLightGroup[] = PALM_BRANCHES[key].map(b => ({ b, bulbs: [] }));
  (PALM_LIGHTS[key] ?? []).forEach((bulb, i) => {
    const ang = Math.atan2(y + bulb[1] / 100 * h - hy, x + bulb[0] / 100 * w - hx) * 180 / Math.PI;
    groups[Math.floor((((ang - first) % 360) + 360) % 360 / span) % n].bulbs.push([bulb[0], bulb[1], bulb[2], i]);
  });
  return groups.filter(g => g.bulbs.length);
}
export const PALM_LIGHT_GROUPS: Record<string, PalmLightGroup[]> = Object.fromEntries(['1', '2', '3a', '3b'].map(k => [k, palmLightGroups(k)]));
/** One piece as it stands in the page: everything about it as one style (its picture itself is --palms, set on the scene). `at`: the corner its place is counted from. */
function piece(name: string, i: number, at: readonly number[], hinge: readonly number[], motion: string): string {
  const [x, y, w, h, ax, ay] = ATLAS.pieces[name][i], q = (v: number) => (v * CQW).toFixed(4) + 'cqw';
  return `left:${q(x - at[0])};top:${q(y - at[1])};width:${q(w)};height:${q(h)};background-size:${q(ATLAS.w)} auto;background-position:${q(-ax)} ${q(-ay)};transform-origin:${q(hinge[0] - x)} ${q(hinge[1] - y)};${motion}`;
}
const swing = (b: PalmBranch) => `--dur:${b.dur};--delay:${b.delay};--amp:${b.amp};--lean:${b.lean};--fdur:${b.fdur};--fdelay:${b.fdelay};--famp:${b.famp}`;
const crown = (key: string, name: string): readonly string[] => (ATLAS.pieces[name] ? PALM_BRANCHES[key].map((b, i) => piece(name, i, PALM_CROWNS[key].box, PALM_CROWNS[key].hub, swing(b))) : []);
const trunk = (name: string): readonly { palm: string; css: string }[] => (ATLAS.pieces[name] ? Object.keys(PALM_TRUNKS).flatMap((palm, p) => TRUNKS_BUILT[palm].segs.map((s, k) => ({ palm, css: piece(name, p * TRUNK_SEGS + k, [0, 0], s.hinge, `--sway:${s.sway};--tx:${s.tx};animation-duration:${PALM_TRUNKS[palm].dur};animation-delay:${PALM_TRUNKS[palm].delay}`) }))) : []);
/** `base`: the crowns under the planes (palm 3's halves, the two small palms); `cover`: the fronds over them; `trunks`, and the lightning's narrower copies of them. */
export const PALM_PIECES = {
  base: { '3a': crown('3a', 'base-3a'), '3b': crown('3b', 'base-3b'), '4': crown('4', 'base-4'), '5': crown('5', 'base-5') } as Record<string, readonly string[]>,
  cover: { '1': crown('1', 'cover-1'), '2': crown('2', 'cover-2'), '3a': crown('3a', 'cover-3a'), '3b': crown('3b', 'cover-3b') } as Record<string, readonly string[]>,
  trunks: trunk('trunks'), silTrunks: trunk('sil-trunks'),
};
