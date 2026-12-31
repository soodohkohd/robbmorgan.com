import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { seasonalShown } from '../../seasonal';

/**
 * TEMPORARY holiday decoration: a string of C9-style Christmas lights
 * looped all the way around the desk-scene monitor bezel (shallow swags
 * along the top and bottom). The two sticky notes are painted into the
 * scene image, so the lights pass "behind" them via an SVG mask that cuts
 * the notes' shapes out of the whole strand (wire, bulbs and glow).
 *
 * Seasonal tag: 'christmas-lights' (see app/seasonal.ts). In 'auto' mode it
 * renders only Dec 1 - Jan 6 (visitor's local date) and switches itself off
 * after the holidays; set the mode to 'on' / 'off' there to force it. To
 * remove it for good, delete this folder, the <app-holiday-lights> line in
 * landing.html (+ its import in landing.ts) and its seasonal.ts entry.
 *
 * Drawn as ONE inline SVG in the scene's native pixel space (viewBox
 * 1670 x 941 — .scene is locked to that aspect ratio), so the bulbs stay
 * aligned to the monitor at every viewport size. Geometry is computed once,
 * deterministically (no Math.random), so the layout is stable across loads.
 *
 * TWINKLE is random (Math.random is fine here — it's only timing): a light
 * timer gives each bulb a small chance per tick to dip to a random brightness
 * for a random moment, glow + glass together, with short CSS fades. Skipped
 * entirely under prefers-reduced-motion (bulbs stay steadily lit).
 */

// Scene-pixel geometry of the monitor bezel (scene is 1670 x 941).
const LEFT_X = 565;     // left bezel edge   (~33.8%)
const RIGHT_X = 1080;   // right bezel edge  (~64.7%)
const TOP_Y = 117;      // top bezel edge    (~12.4%)
const BOTTOM_Y = 493;   // bottom bezel edge (~52.4%)
const CORNER = 16;      // corner radius the wire rounds
const SWAG_SPAN = 62;   // spacing of the hang points along the top
const SWAG_SAG = 9;     // how far the wire droops between hang points (top)
const BOTTOM_SAG = 6;   // ...and along the bottom edge

// The two sticky notes (painted into the scene) in scene px; the strand is
// masked out inside them so it reads as running behind the notes.
const NOTES = [
  '578,451 698,447 701,526 578,530',     // "Desk of: Robb Morgan"
  '954,445 1071,442 1074,522 955,525',   // "Hover objects and click."
];
const BULB_GAP = 40;    // arc-length spacing between bulbs
const BULB_SCALE = 1.35; // bulb size multiplier (bulb shape is drawn ~12px long)

const TWINKLE_TICK_MS = 140;   // how often the twinkle timer runs
const TWINKLE_CHANCE = 0.035;  // per bulb per tick (~1 twinkle per bulb every ~4s)
export const DIM_MS = [200, 1200];    // how long a dip lasts (random in range)
export const DIM_LEVEL = [0.12, 0.6]; // how bright a bulb is mid-dip (1 = full)

export const COLORS = ['#ff3b30', '#2ecc40', '#ffb020', '#2f7bff'] as const; // red, green, amber, blue
/** Halloween (tag `halloween-lights`): the same strand in orange and purple. */
export const HALLOWEEN = ['#ff7a12', '#9b3cff', '#ff9a2e', '#7a2bd6'] as const;

interface Bulb {
  transform: string;
  /** Palette slot (0-3): the colour comes from the active palette. */
  ci: number;
  glow: string;
}

/** Wire as a dense closed polyline, clockwise: up the left, across the top,
 *  down the right, back along the bottom. */
function wirePoints(): [number, number][] {
  const pts: [number, number][] = [];
  const arc = (cx: number, cy: number, a0: number, a1: number) => {
    for (let a = a0; a <= a1; a += 10) {
      const r = (a * Math.PI) / 180;
      pts.push([cx + CORNER * Math.cos(r), cy + CORNER * Math.sin(r)]);
    }
  };
  const swags = (xa: number, xb: number, y: number, sag: number) => {
    const n = Math.max(1, Math.round(Math.abs(xb - xa) / SWAG_SPAN));
    const span = (xb - xa) / n;
    const steps = Math.ceil(Math.abs(xb - xa) / 3);
    for (let k = 0; k <= steps; k++) {
      const x = xa + ((xb - xa) * k) / steps;
      const u = (((x - xa) / span) % 1 + 1) % 1;
      pts.push([x, y + sag * Math.sin(Math.PI * u)]);
    }
  };
  // Left side, bottom -> top, with a slight lazy wave.
  for (let y = BOTTOM_Y - CORNER; y >= TOP_Y + CORNER; y -= 4) {
    pts.push([LEFT_X - 2 * Math.sin((y - TOP_Y) / 23), y]);
  }
  arc(LEFT_X + CORNER, TOP_Y + CORNER, 180, 270);                // top-left
  swags(LEFT_X + CORNER, RIGHT_X - CORNER, TOP_Y, SWAG_SAG);      // top
  arc(RIGHT_X - CORNER, TOP_Y + CORNER, 270, 360);               // top-right
  // Right side, top -> bottom.
  for (let y = TOP_Y + CORNER; y <= BOTTOM_Y - CORNER; y += 4) {
    pts.push([RIGHT_X + 2 * Math.sin((y - TOP_Y) / 23), y]);
  }
  arc(RIGHT_X - CORNER, BOTTOM_Y - CORNER, 0, 90);               // bottom-right
  swags(RIGHT_X - CORNER, LEFT_X + CORNER, BOTTOM_Y, BOTTOM_SAG); // bottom (right -> left)
  arc(LEFT_X + CORNER, BOTTOM_Y - CORNER, 90, 180);              // bottom-left
  pts.push(pts[0]);                                              // close the loop
  return pts;
}

function buildBulbs(pts: [number, number][]): Bulb[] {
  const bulbs: Bulb[] = [];
  let next = BULB_GAP / 2;
  let walked = 0;
  let i = 0;
  for (let k = 1; k < pts.length; k++) {
    const [ax, ay] = pts[k - 1];
    const [bx, by] = pts[k];
    const seg = Math.hypot(bx - ax, by - ay);
    while (walked + seg >= next) {
      const t = (next - walked) / seg;
      const x = ax + (bx - ax) * t;
      const y = ay + (by - ay) * t;
      // Wire runs clockwise, so the outward normal is the tangent rotated -90deg.
      const tx = (bx - ax) / seg;
      const ty = (by - ay) / seg;
      const out = (Math.atan2(-tx, ty) * 180) / Math.PI;
      // Alternate the bulbs either side of straight-out, like a real strand.
      const tilt = (i % 2 === 0 ? 1 : -1) * (22 + ((i * 37) % 17));
      bulbs.push({
        transform: `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${(out + tilt).toFixed(1)}) scale(${BULB_SCALE})`,
        ci: i % COLORS.length,
        glow: `url(#hl-glow-${i % COLORS.length})`,
      });
      i++;
      next += BULB_GAP;
    }
    walked += seg;
  }
  return bulbs;
}

@Component({
  selector: 'app-holiday-lights',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (show()) {
      <svg class="holiday-lights" viewBox="0 0 1670 941" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          @for (c of colors(); track $index) {
            <radialGradient [attr.id]="'hl-glow-' + $index">
              <stop offset="0" [attr.stop-color]="c" stop-opacity="1" />
              <stop offset="0.45" [attr.stop-color]="c" stop-opacity="0.4" />
              <stop offset="1" [attr.stop-color]="c" stop-opacity="0" />
            </radialGradient>
          }
          <mask id="hl-notes" maskUnits="userSpaceOnUse" x="0" y="0" width="1670" height="941">
            <rect width="1670" height="941" fill="#fff" />
            @for (n of notes; track $index) {
              <polygon [attr.points]="n" fill="#000" />
            }
          </mask>
        </defs>
        <g mask="url(#hl-notes)">
        <path class="wire" [attr.d]="wire" />
        @for (b of bulbs; track $index) {
          <g [attr.transform]="b.transform">
            <!-- glow (drawn first, screen-blended), then socket, bulb, dimmer, highlight -->
            <circle class="glow" cx="9" cy="0" r="15" [attr.fill]="b.glow"
                    [style.opacity]="levels()[$index]" />
            <rect class="socket" x="-0.5" y="-2.3" width="4.4" height="4.6" rx="1" />
            <path class="bulb" [attr.fill]="colors()[b.ci]"
                  d="M3.6,-2.2 C7.2,-3.1 10.8,-1.8 12.4,0 C10.8,1.8 7.2,3.1 3.6,2.2 Z" />
            <path class="dim" [style.opacity]="(1 - levels()[$index]) * 0.65"
                  d="M3.6,-2.2 C7.2,-3.1 10.8,-1.8 12.4,0 C10.8,1.8 7.2,3.1 3.6,2.2 Z" />
            <ellipse class="hi" cx="8" cy="-0.6" rx="2.6" ry="0.8"
                     [style.opacity]="0.55 * levels()[$index]" />
          </g>
        }
        </g>
      </svg>
    }
  `,
  styles: `
    :host { display: contents; }
    .holiday-lights {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      pointer-events: none;
      overflow: visible;
    }
    .wire {
      fill: none;
      stroke: #142014;
      stroke-width: 1.5;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    .socket { fill: #1d3a1f; }
    .bulb { stroke: rgba(0, 0, 0, 0.25); stroke-width: 0.4; }
    .hi { fill: #fff; }
    .glow {
      mix-blend-mode: screen;
      transition: opacity 180ms ease-in-out;
    }
    .dim {
      fill: #000;
      transition: opacity 180ms ease-in-out;
    }
    .hi { transition: opacity 180ms ease-in-out; }
  `,
})
export class HolidayLights {
  /** Date window, or the scene picker's Season pick (reactive). */
  private readonly halloween = computed(() => seasonalShown('halloween-lights'));
  readonly show = computed(() => seasonalShown('christmas-lights') || this.halloween());
  readonly colors = computed<readonly string[]>(() => (this.halloween() ? HALLOWEEN : COLORS));
  readonly notes = NOTES;
  private readonly pts = wirePoints();
  readonly wire = 'M' + this.pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' L');
  readonly bulbs = buildBulbs(this.pts);
  /** Per-bulb brightness, 1 = full. Driven by the random twinkle timer. */
  readonly levels = signal<number[]>(this.bulbs.map(() => 1));

  constructor() {
    const reduce =
      typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) return;           // (runs even while hidden: the Season pick can turn the lights on)
    const until = this.bulbs.map(() => 0);
    const level = this.bulbs.map(() => 1);
    const rand = ([lo, hi]: number[]) => lo + Math.random() * (hi - lo);
    const id = setInterval(() => {
      if (!this.show()) return;
      const now = performance.now();
      let changed = false;
      for (let i = 0; i < until.length; i++) {
        if (until[i] && now >= until[i]) {           // dip over: back to full
          until[i] = 0; level[i] = 1; changed = true;
        } else if (!until[i] && Math.random() < TWINKLE_CHANCE) {
          until[i] = now + rand(DIM_MS); level[i] = rand(DIM_LEVEL); changed = true;
        }
      }
      if (changed) this.levels.set([...level]);
    }, TWINKLE_TICK_MS);
    inject(DestroyRef).onDestroy(() => clearInterval(id));
  }
}
