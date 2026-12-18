import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, input, signal } from '@angular/core';
import { seasonalShown } from '../../seasonal';

/**
 * Halloween SPIDER WEB + a WALKING SPIDER (tag `halloween-web`) and a
 * "BOO!" ghost cling (tag `halloween-boo`):
 *  - a big real dew-covered orb web on the right side of the right window
 *    (halloween/web-1.png, faded edges + anchor threads; a second web was
 *    tried and removed), keyed by artifacts/make-halloween-web.py;
 *  - a real garden spider, cut from video (artifacts/halloween/
 *    key-spider-walk.py): it rests at the hub, and now and then really
 *    WALKS (spider-walk.webp, real leg motion) a little way along the silk,
 *    pauses there (spider-b.png), and walks back (spider-walk-back.webp).
 *    Drawn after the webs, so it's in front of the silk.
 * Lit per time of day. Scene px, 1 px = 100/1670 cqw.
 */
type Phase = 'hub' | 'out' | 'away' | 'back';
const HUB: [number, number] = [1541, 78];
const AWAY: [number, number] = [1556, 96];
const WALK_MS = 5720;
const rand = (lo: number, hi: number) => lo + Math.random() * (hi - lo);

@Component({
  selector: 'app-halloween',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[attr.data-time]': 'time()' },
  template: `
    @if (webOn()) {
      <img class="web w1" src="/halloween/web-1.png" alt="" aria-hidden="true" />
      <!-- (the spider is drawn after the webs: in front of the silk) -->
      <img class="spider" [src]="src()" alt="" aria-hidden="true"
           [class.walking]="phase() === 'out' || phase() === 'back'"
           [style.left.cqw]="(pos()[0] - 25) * px" [style.top.cqw]="(pos()[1] - 25) * px" />
    }
    @if (batClingsOn()) {
      <!-- bat window clings: black vinyl silhouettes, the strip above the monitor -->
      <svg class="bat-clings" viewBox="0 0 1670 941" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id="bc-gloss" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="#fff" stop-opacity="0.22" />
            <stop offset="0.45" stop-color="#fff" stop-opacity="0" />
          </linearGradient>
        </defs>
        @for (b of batClings; track $index) {
          <g [attr.transform]="'translate(' + b.x + ' ' + b.y + ') rotate(' + b.r + ') scale(' + b.s + ')'">
            <path class="bat-vinyl" [attr.d]="batPath" />
            <path fill="url(#bc-gloss)" [attr.d]="batPath" />
          </g>
        }
      </svg>
    }
    @if (booOn()) {
      <!-- "BOO!" ghost window cling: white vinyl, slightly see-through -->
      <svg class="boo" viewBox="0 0 1670 941" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <radialGradient id="boo-body" cx="0.42" cy="0.3" r="0.8">
            <stop offset="0" stop-color="#ffffff" />
            <stop offset="0.7" stop-color="#eef0f3" />
            <stop offset="1" stop-color="#d4d8de" />
          </radialGradient>
          <linearGradient id="boo-gloss" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="#fff" stop-opacity="0.7" />
            <stop offset="0.4" stop-color="#fff" stop-opacity="0" />
          </linearGradient>
        </defs>
        <g transform="translate(418 128) rotate(6)">
          <path class="ghost" d="M-30,62 L-30,6 C-30,-22 -14,-38 0,-38 C14,-38 30,-22 30,6 L30,62 C24,54 18,54 13,62 C8,54 2,54 -3,62 C-8,54 -14,54 -19,62 C-23,55 -27,56 -30,62 Z" />
          <path class="ghost-arm" d="M-29,14 C-40,10 -46,2 -44,-6 C-40,0 -34,4 -29,4 Z" />
          <path class="ghost-arm" d="M29,14 C40,8 44,0 42,-8 C38,-2 33,2 29,4 Z" />
          <path fill="url(#boo-gloss)" d="M-30,62 L-30,6 C-30,-22 -14,-38 0,-38 C14,-38 30,-22 30,6 L30,62 Z" />
          <ellipse class="face" cx="-10" cy="-6" rx="5" ry="7.5" />
          <ellipse class="face" cx="10" cy="-6" rx="5" ry="7.5" />
          <ellipse class="face" cx="0" cy="14" rx="7" ry="9.5" />
          <circle fill="#fff" cx="-8.5" cy="-9" r="1.4" /><circle fill="#fff" cx="11.5" cy="-9" r="1.4" />
        </g>
        <text class="boo-text" x="336" y="128" transform="rotate(-8 336 128)">BOO!</text>
      </svg>
    }
  `,
  styles: `
    .bat-clings { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; opacity: 0.92; }
    .bat-vinyl { fill: #141113; stroke: #2a2528; stroke-width: 0.6; }
    :host([data-time='night']) .bat-clings { opacity: 0.75; }
    .boo { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; opacity: 0.88; }
    .ghost, .ghost-arm { fill: url(#boo-body); stroke: #b9bec6; stroke-width: 1; }
    .face { fill: #1c1a1e; }
    .boo-text {
      font: 900 30px 'Arial Rounded MT Bold', 'Trebuchet MS', var(--sans);
      fill: #ff7a12; stroke: #fff; stroke-width: 3px; paint-order: stroke; letter-spacing: 1px;
    }
    :host([data-time='evening']) .boo { filter: sepia(0.75) saturate(1.9) hue-rotate(-22deg) brightness(0.82); }
    :host([data-time='night']) .boo { filter: brightness(0.45) saturate(0.8); opacity: 0.8; }
    :host { display: contents; }
    img { position: absolute; pointer-events: none; }
    /* 1278 x 2130 at 0.2 = 256 x 426 scene px (fades out softly; anchor
       threads run down to the window's bottom); hub (image 635, 372) at
       scene (1541, 78) */
    .w1 {
      left: calc(1414 * 0.05988cqw);
      top: calc(4 * 0.05988cqw);
      width: calc(256 * 0.05988cqw);
      height: calc(426 * 0.05988cqw);
    }
    .web { filter: brightness(0.86) drop-shadow(0 0 0.04cqw rgba(150, 156, 166, 0.45)); }
    /* the spider's 150 px frame shown at 50 x 50 scene px (spider ~40 px),
       centred on its body */
    .spider {
      width: calc(50 * 0.05988cqw);
      height: calc(50 * 0.05988cqw);
      filter: drop-shadow(0 0 0.05cqw rgba(0, 0, 0, 0.5));
    }
    .spider.walking { transition: left 5.72s linear, top 5.72s linear; }
    :host([data-time='evening']) .web { filter: sepia(0.6) saturate(1.6) brightness(1.1) drop-shadow(0 0 0.04cqw rgba(205, 170, 130, 0.45)); }
    :host([data-time='evening']) .spider { filter: sepia(0.8) saturate(2.1) hue-rotate(-24deg) brightness(0.74) contrast(0.95); }
    :host([data-time='night']) .web { opacity: 0.85; filter: brightness(1.1) hue-rotate(190deg) saturate(0.4); }
    :host([data-time='night']) .spider { filter: brightness(0.55) saturate(0.6); }
  `,
})
export class Halloween {
  readonly time = input<string>('afternoon');
  readonly px = 100 / 1670;
  readonly webOn = computed(() => seasonalShown('halloween-web'));
  readonly booOn = computed(() => seasonalShown('halloween-boo'));
  readonly batClingsOn = computed(() => seasonalShown('halloween-bat-clings'));
  /** Classic bat silhouette, centred, ~92 x 34 units, scalloped wings. */
  readonly batPath = 'M0,-9 L2.6,-14.5 L4.2,-8 C9,-8 14,-13 20,-20 C26,-16 34,-14 46,-16 C40,-10 40,-4 42,2 C36,-2 30,0 27,6 C23,1 17,1 13,6 C10,2 6,1 4,4 C3,9 1.5,12 0,14 C-1.5,12 -3,9 -4,4 C-6,1 -10,2 -13,6 C-17,1 -23,1 -27,6 C-30,0 -36,-2 -42,2 C-40,-4 -40,-10 -46,-16 C-34,-14 -26,-16 -20,-20 C-14,-13 -9,-8 -4.2,-8 L-2.6,-14.5 Z';
  /** Scene px, the strip of window above the monitor (clear of the lights). */
  readonly batClings = [
    { x: 640, y: 48, s: 0.9, r: -14 },
    { x: 735, y: 82, s: 0.55, r: 10 },
    { x: 842, y: 36, s: 0.7, r: -6 },
    { x: 940, y: 70, s: 1.05, r: 12 },
    { x: 1030, y: 30, s: 0.5, r: -18 },
  ];
  readonly phase = signal<Phase>('hub');
  private readonly n = signal(0);
  readonly pos = computed<[number, number]>(() => {
    const p = this.phase();
    return p === 'hub' || p === 'back' ? (p === 'back' ? HUB : HUB) : AWAY;
  });
  readonly src = computed(() => {
    const p = this.phase(), n = this.n();
    return p === 'out' ? `/halloween/spider-walk.webp?n=${n}`
      : p === 'back' ? `/halloween/spider-walk-back.webp?n=${n}`
      : p === 'away' ? '/halloween/spider-b.png' : '/halloween/spider-a.png';
  });
  private timer?: ReturnType<typeof setTimeout>;

  constructor() {
    for (const f of ['spider-a.png', 'spider-b.png', 'spider-walk.webp', 'spider-walk-back.webp']) new Image().src = `/halloween/${f}`;
    const reduce = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!reduce) this.later(rand(6000, 14000), () => this.walk('out'));
    inject(DestroyRef).onDestroy(() => clearTimeout(this.timer));
  }

  private later(ms: number, fn: () => void): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(fn, ms);
  }

  /** One real walk along the silk, then a rest, then the walk back. */
  private walk(dir: 'out' | 'back'): void {
    if (!this.webOn()) { this.later(20000, () => this.walk(dir)); return; }
    this.n.update(v => v + 1);
    this.phase.set(dir);                     // position transitions over the walk
    this.later(WALK_MS, () => {
      if (dir === 'out') { this.phase.set('away'); this.later(rand(8000, 16000), () => this.walk('back')); }
      else { this.phase.set('hub'); this.later(rand(15000, 30000), () => this.walk('out')); }
    });
  }
}
