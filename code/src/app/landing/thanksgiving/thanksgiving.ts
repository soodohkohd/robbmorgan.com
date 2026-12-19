import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { seasonalShown } from '../../seasonal';

/* ---- the LEAF GARLAND: swags like the July 4th bunting (frame to frame) -- */
const LEFT_X = 6, RIGHT_X = 1664, TOP_Y = 6, SWAGS = 9, DEPTH = 40;
const LEAVES = ['maple-gold', 'maple-red', 'maple-brown', 'oak-red', 'oak-orange', 'oak-brown'].map(n => `/thanksgiving/${n}.webp`);
/** fs: foreshortening across the leaf (it's turned away from us), 1 = flat on */
interface GLeaf { x: number; y: number; s: number; r: number; flip: boolean; fs: number; src: string; }

/** A fixed pseudo-random sequence, so the garland looks the same every visit. */
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

interface GSwag { twine: string; back: GLeaf[]; front: GLeaf[]; origin: string; dur: number; delay: number; }

function buildGarland(): { swags: GSwag[]; knots: GLeaf[] } {
  const rnd = seeded(1121);
  const span = (RIGHT_X - LEFT_X) / SWAGS;
  const swags: GSwag[] = [], knots: GLeaf[] = [];
  const leaf = (x: number, y: number, tangent: number, big = 1): GLeaf => {
    const flip = rnd() < 0.5;
    // the sprite's stem points LEFT: +90 deg hangs it stem-up (mirrored: -90)
    const hang = flip ? -90 : 90;
    return { x: x + (rnd() - 0.5) * 8, y: y + (rnd() - 0.25) * 12, s: (36 + rnd() * 22) * big,
             r: hang + tangent + (rnd() - 0.5) * 110, flip, fs: 0.55 + rnd() * 0.45,
             src: LEAVES[Math.floor(rnd() * LEAVES.length)] };
  };
  for (let k = 0; k < SWAGS; k++) {
    const x0 = LEFT_X + span * k, x1 = x0 + span;
    const pts: string[] = [];
    for (let i = 0; i <= 24; i++) {
      const u = i / 24;
      pts.push(`${(x0 + (x1 - x0) * u).toFixed(1)},${(TOP_Y + DEPTH * Math.sin(Math.PI * u)).toFixed(1)}`);
    }
    const back: GLeaf[] = [], front: GLeaf[] = [];
    const twine = `M${pts.join(' L')}`;
    // leaves along the swag, ~12 px apart (dense, overlapping), alternately
    // behind and in front
    const n = Math.round(span / 12);
    for (let i = 0; i <= n; i++) {
      const u = i / n;
      const x = x0 + (x1 - x0) * u, y = TOP_Y + DEPTH * Math.sin(Math.PI * u);
      const tangent = Math.atan2(DEPTH * Math.PI * Math.cos(Math.PI * u), x1 - x0) * 180 / Math.PI;
      (i % 2 ? front : back).push(leaf(x, y, tangent));
    }
    // a little bunch where each swag is hung
    swags.push({ twine, back, front, origin: `${((x0 + x1) / 2).toFixed(1)}px ${TOP_Y}px`,
                 dur: 3.5 + ((k * 7) % 5) * 0.5, delay: -((k * 13) % 9) * 0.7 });
    // a little bunch where each swag is hung (static: it's the hanging point)
    for (let j = 0; j < 5; j++) knots.push(leaf(x0 + (rnd() - 0.5) * 18, TOP_Y + 4 + rnd() * 12, 0, 1.15));
  }
  for (let j = 0; j < 5; j++) knots.push(leaf(RIGHT_X + (rnd() - 0.5) * 18, TOP_Y + 4 + rnd() * 12, 0, 1.15));
  return { swags, knots };
}

/**
 * Thanksgiving on the desk (theme `thanksgiving`, Nov 1-30):
 *  - `thanksgiving-pumpkins`: Robb's pumpkin photo (whole, upright, side-on),
 *    cut off its white by artifacts/thanksgiving/make-pumpkins.py and
 *    otherwise unmodified (no added shading); its shadow on the book is drawn here, sitting on top of the book stack, big enough that
 *    its base nearly covers the top book.
 *  - `thanksgiving-garland`: a garland of real autumn leaves (one maple leaf
 *    photo in three colours, artifacts/thanksgiving/make-leaf-garland.py) in
 *    9 swags across the whole top of the window, like the July 4th bunting;
 *    leaves turned / mirrored / sized at random (fixed seed), a back layer
 *    slightly darker, a little bunch at each hanging point.
 * Lit per time of day like the other desk decorations (backlit by the
 * window). Scene px, 1 px = 100/1670 cqw.
 */
@Component({
  selector: 'app-thanksgiving',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[attr.data-time]': 'time()' },
  template: `
    @if (garlandOn()) {
      <!-- autumn leaf garland across the top of the window (inside the room) -->
      <svg class="garland" viewBox="0 0 1670 941" preserveAspectRatio="none" aria-hidden="true">
        @for (w of g.swags; track $index) {
          <!-- a small breeze in the room: each swag sways on its own rhythm,
               pivoting on its hanging points (like the July 4th bunting) -->
          <g class="breeze" [style.transform-origin]="w.origin"
             [style.animation-duration]="w.dur + 's'" [style.animation-delay]="w.delay + 's'">
            <path class="twine" [attr.d]="w.twine" />
            <g class="back">
              @for (l of w.back; track $index) {
                <image [attr.href]="l.src" [attr.width]="l.s" [attr.height]="l.s"
                       [attr.transform]="'translate(' + l.x + ' ' + l.y + ') rotate(' + l.r + ') scale(' + (l.flip ? -1 : 1) + ' ' + l.fs + ') translate(' + (-l.s * 0.2) + ' ' + (-l.s / 2) + ')'" />
              }
            </g>
            @for (l of w.front; track $index) {
              <image [attr.href]="l.src" [attr.width]="l.s" [attr.height]="l.s"
                     [attr.transform]="'translate(' + l.x + ' ' + l.y + ') rotate(' + l.r + ') scale(' + (l.flip ? -1 : 1) + ' ' + l.fs + ') translate(' + (-l.s * 0.2) + ' ' + (-l.s / 2) + ')'" />
            }
          </g>
        }
        @for (l of g.knots; track $index) {
          <image [attr.href]="l.src" [attr.width]="l.s" [attr.height]="l.s"
                 [attr.transform]="'translate(' + l.x + ' ' + l.y + ') rotate(' + l.r + ') scale(' + (l.flip ? -1 : 1) + ' ' + l.fs + ') translate(' + (-l.s * 0.2) + ' ' + (-l.s / 2) + ')'" />
        }
      </svg>
    }
    @if (pumpkinsOn()) {
      <!-- its shadow on the top book (scene px), clipped to the cover. Light
           from the window behind it on the right, like the coffee mug: a dark
           contact line under the base, a shade under it, and a soft cast that
           falls toward the viewer and to the LEFT -->
      <svg class="pumpkin-shadow" viewBox="0 0 1670 941" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <clipPath id="tg-cover"><polygon points="1200,438 1466,464 1445,498 1135,473" /></clipPath>
          <filter id="tg-cast" x="-50%" y="-300%" width="200%" height="700%"><feGaussianBlur stdDeviation="7" /></filter>
          <filter id="tg-under" x="-50%" y="-300%" width="200%" height="700%"><feGaussianBlur stdDeviation="3.5" /></filter>
          <filter id="tg-front" x="-20%" y="-100%" width="140%" height="300%"><feGaussianBlur stdDeviation="3" /></filter>
          <linearGradient id="tg-front-g" gradientUnits="userSpaceOnUse" x1="1188" y1="0" x2="1390" y2="0">
            <stop offset="0" stop-color="#1a0905" stop-opacity="0" />
            <stop offset="0.22" stop-color="#1a0905" stop-opacity="0.38" />
            <stop offset="0.6" stop-color="#1a0905" stop-opacity="0.62" />
            <stop offset="0.88" stop-color="#1a0905" stop-opacity="0.5" />
            <stop offset="1" stop-color="#1a0905" stop-opacity="0.15" />
          </linearGradient>
          <filter id="tg-touch" x="-30%" y="-300%" width="160%" height="700%"><feGaussianBlur stdDeviation="1.4" /></filter>
        </defs>
        <g clip-path="url(#tg-cover)">
          <!-- shapes drawn for the pumpkin at x 1202; shifted with it (the cover clip stays put) -->
          <g transform="translate(10 0)">
          <!-- the shade in FRONT of the base, out to the cover's front edge
               (the clip makes it end exactly at the edge) -->
          <path d="M1186,471 C1230,466 1320,470 1392,480 L1396,512 L1180,512 Z" fill="url(#tg-front-g)" filter="url(#tg-front)" />
          <ellipse class="cast" cx="1232" cy="473" rx="118" ry="11" transform="rotate(5.5 1232 473)" filter="url(#tg-cast)" />
          <ellipse class="under" cx="1292" cy="475" rx="78" ry="7" transform="rotate(5.5 1292 475)" filter="url(#tg-under)" />
          <ellipse class="touch" cx="1314" cy="476.5" rx="58" ry="2.6" filter="url(#tg-touch)" />
          </g>
        </g>
      </svg>
      <img class="pumpkins" src="/thanksgiving/pumpkin.webp" alt="" aria-hidden="true" />
      <!-- shading ON the pumpkin, like the pot by the curtain: the left side
           (away from the window light behind / right) in shade. A separate
           layer masked to the pumpkin's own shape, so the photo is untouched -->
      <div class="pumpkin-shade" aria-hidden="true"></div>
    }
  `,
  styles: `
    :host { display: contents; }
    /* Hung against the bright window, the leaves are BACKLIT: light shines
       THROUGH them, so by day they glow (richer, a warm halo at the edges),
       at sunset they glow orange-gold, at night they're dark silhouettes
       against the moonlit glass. The back layer sits a little in shadow. */
    .garland {
      position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none;
      filter: saturate(1.2) brightness(1.04) contrast(1.06) drop-shadow(0 0 0.12cqw rgba(255, 176, 70, 0.45)) blur(0.25px);
    }
    .breeze { transform-box: view-box; animation: leaf-breeze ease-in-out infinite alternate; }
    @keyframes leaf-breeze {
      0%   { transform: skewX(-2.6deg) scaleY(1); }
      50%  { transform: skewX(0.4deg) scaleY(0.84); }
      100% { transform: skewX(3deg) scaleY(0.92); }
    }
    @media (prefers-reduced-motion: reduce) { .breeze { animation: none; } }
    .twine { fill: none; stroke: #4a3220; stroke-width: 1.2; }
    .garland .back { filter: brightness(0.7) saturate(0.9); }
    :host([data-time='morning']) .garland { filter: saturate(1.1) brightness(1.06) contrast(1.04) drop-shadow(0 0 0.12cqw rgba(255, 200, 120, 0.4)) blur(0.25px); }
    :host([data-time='evening']) .garland { filter: sepia(0.35) saturate(1.7) hue-rotate(-12deg) brightness(0.92) contrast(1.05) drop-shadow(0 0 0.16cqw rgba(255, 140, 40, 0.55)) blur(0.25px); }
    /* night: a darker version of the evening look (not grey) */
    :host([data-time='night']) .garland { filter: sepia(0.35) saturate(1.4) hue-rotate(-12deg) brightness(0.36) blur(0.3px); }
    /* the pumpkin sprite (296 x 292, the pumpkin itself) at 225 scene px
       wide, centred on the top book, its base on the cover at y ~470 */
    .pumpkins {
      position: absolute; pointer-events: none;
      left: calc(1212 * 0.05988cqw); top: calc(256 * 0.05988cqw);
      width: calc(225 * 0.05988cqw);
      /* the original photo as-is by day (no grade); evening / night below */
    }
    .pumpkin-shade {
      position: absolute; pointer-events: none;
      left: calc(1212 * 0.05988cqw); top: calc(256 * 0.05988cqw);
      width: calc(225 * 0.05988cqw); aspect-ratio: 296 / 292;
      -webkit-mask: url(/thanksgiving/pumpkin.webp) 0 0 / 100% 100% no-repeat;
      mask: url(/thanksgiving/pumpkin.webp) 0 0 / 100% 100% no-repeat;
      background:
        linear-gradient(to right, rgba(45, 16, 4, 0.78) 0%, rgba(45, 16, 4, 0.58) 20%, rgba(45, 16, 4, 0.3) 46%, rgba(45, 16, 4, 0.1) 63%, rgba(45, 16, 4, 0) 74%),
        radial-gradient(120% 60% at 15% 100%, rgba(40, 14, 4, 0.38), rgba(40, 14, 4, 0) 72%);
      mix-blend-mode: multiply;
    }
    .pumpkin-shadow { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; mix-blend-mode: multiply; }
    .cast { fill: #1a0905; opacity: 0.75; }
    .under { fill: #120603; opacity: 0.8; }
    .touch { fill: #050201; opacity: 0.95; }
    /* softer by night: little direct light, so less contrast */
    :host([data-time='night']) .pumpkin-shadow { opacity: 0.7; }
    :host([data-time='evening']) .pumpkins { filter: sepia(0.5) saturate(1.5) hue-rotate(-16deg) brightness(0.78) blur(0.3px); }
    /* night: a darker version of the evening look (not grey) */
    :host([data-time='night']) .pumpkins { filter: sepia(0.5) saturate(1.3) hue-rotate(-16deg) brightness(0.34) blur(0.3px); }
  `,
})
export class Thanksgiving {
  readonly time = input<string>('afternoon');
  readonly pumpkinsOn = computed(() => seasonalShown('thanksgiving-pumpkins'));
  readonly garlandOn = computed(() => seasonalShown('thanksgiving-garland'));
  readonly g = buildGarland();
}
