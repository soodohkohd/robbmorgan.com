import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, computed, inject, input, signal } from '@angular/core';
import { seasonalShown } from '../../seasonal';
import { BAT, GHOST } from '../halloween/shapes';
import { DOOR_GLASS } from './door-glass';

/* Halloween's black vinyl BATS on the balcony's sliding doors (Robb, Dec 31 2026: here, no longer on the office window; tag
 * halloween-bat-clings). They slide with the panels. Double-click / double-tap any of them: all peel off the glass and
 * fly at the viewer, flapping and squeaking, and the clings fade back in after.
 * And the white "BOO!" GHOST (tag halloween-boo), on the left panel (moved here from the office window, Robb, same day):
 * double-clicked, it peels off and comes at the viewer howling, swelling and fading without a stop; the lettering stays. */
interface Cling { x: number; y: number; s: number; r: number; }
const PANELS: Cling[][] = [
  [{ x: 525, y: 172, s: 1.35, r: -14 }, { x: 798, y: 262, s: 0.8, r: 12 }, { x: 772, y: 146, s: 1, r: -7 }, { x: 500, y: 432, s: 0.7, r: 16 }],
  [{ x: 972, y: 158, s: 0.85, r: 13 }, { x: 1226, y: 176, s: 1.4, r: -10 }, { x: 1098, y: 122, s: 0.65, r: -18 }, { x: 1272, y: 372, s: 0.75, r: 15 }],
];
/** The ghost: its middle, size and tilt. */
const BOO = { x: 690, y: 290, s: 1.5, r: 6 };
/** How many times its size it is when it reaches us. */
const NEAR = 9;
interface Flight { x: number; y: number; w: number; h: number; tx: number; ty: number; from: number; r0: number; r1: number; dur: number; delay: number; phase: number }

@Component({
  selector: 'app-door-halloween',
  imports: [NgTemplateOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'aria-hidden': 'true', '[attr.data-time]': 'time()', '(document:pointerdown)': 'tap($event)' },
  template: `
    @if (show()) {
      <div class="doors" [class.open]="open()" [class.gone]="flights()" [class.back-in]="back()">
        @for (panel of panels; track $index) {
          <svg class="sheet" viewBox="0 0 1536 1024" preserveAspectRatio="none">
            <defs><linearGradient id="db-gloss" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0.16" /><stop offset="0.45" stop-color="#fff" stop-opacity="0" /></linearGradient></defs>
            @for (b of panel; track $index) {
              <g class="bat" [attr.data-s]="b.s" [attr.data-r]="b.r" [attr.transform]="'translate(' + b.x + ' ' + b.y + ') rotate(' + b.r + ') scale(' + b.s + ')'"><path class="vinyl" [attr.d]="bat" /><path fill="url(#db-gloss)" [attr.d]="bat" /></g>
            }
          </svg>
        }
      </div>
      @if (flights(); as all) {
        <div class="fly">
          <svg width="0" height="0"><clipPath id="db-l"><rect x="-50" y="-30" width="47" height="60" /></clipPath><clipPath id="db-r"><rect x="3" y="-30" width="47" height="60" /></clipPath><clipPath id="db-b"><rect x="-5" y="-30" width="10" height="60" /></clipPath></svg>
          @for (f of all; track $index) {
            <div class="one" [style.left.cqw]="f.x" [style.top.cqw]="f.y" [style.--w]="f.w + 'cqw'" [style.--h]="f.h + 'cqw'" [style.--tx]="f.tx + 'cqw'" [style.--ty]="f.ty + 'cqw'" [style.--from]="f.from"
              [style.--r0]="f.r0 + 'deg'" [style.--r1]="f.r1 + 'deg'" [style.animation-duration]="f.dur + 's'" [style.animation-delay]="f.delay + 's'">
              <svg viewBox="-48 -22 96 40">
                <g class="wing l" [style.animation-delay]="f.phase + 's'"><path class="vinyl" [attr.d]="bat" clip-path="url(#db-l)" /></g>
                <g class="wing r" [style.animation-delay]="f.phase + 's'"><path class="vinyl" [attr.d]="bat" clip-path="url(#db-r)" /></g>
                <path class="vinyl" [attr.d]="bat" clip-path="url(#db-b)" />
              </svg>
            </div>
          }
        </div>
      }
    }
    @if (booOn()) {
      <svg width="0" height="0" class="defs"><defs>
        <radialGradient id="db-sheet" cx="0.42" cy="0.3" r="0.8"><stop offset="0" stop-color="#fff" /><stop offset="0.7" stop-color="#eef0f3" /><stop offset="1" stop-color="#d4d8de" /></radialGradient>
        <linearGradient id="db-shine" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0.7" /><stop offset="0.4" stop-color="#fff" stop-opacity="0" /></linearGradient>
      </defs></svg>
      <div class="doors boo" [class.open]="open()">
        <svg class="sheet" viewBox="0 0 1536 1024" preserveAspectRatio="none">
          <g [attr.transform]="'translate(' + boo.x + ' ' + boo.y + ') scale(' + boo.s + ')'">
            <g class="ghost" [class.off]="haunt()" [class.again]="ghostBack()" [attr.transform]="'rotate(' + boo.r + ')'"><ng-container *ngTemplateOutlet="sheet" /><ng-container *ngTemplateOutlet="face" /></g>
            <text x="-122" y="4" transform="rotate(-8 -122 4)">BOO!</text>
          </g>
        </svg>
      </div>
      @if (haunt(); as h) {
        <div class="fly"><div class="coming-ghost" [style.left.cqw]="h.x" [style.top.cqw]="h.y" (animationend)="$event.target === $event.currentTarget && ghostDone()"><div class="sway">
          <svg class="cloth" viewBox="-50 -45 100 112"><ng-container *ngTemplateOutlet="sheet" /></svg><svg class="looks" viewBox="-50 -45 100 112"><ng-container *ngTemplateOutlet="face" /></svg>
        </div></div></div>
      }
    }
    <ng-template #sheet><svg:path class="cloth-of" [attr.d]="ghost.body" /><svg:path class="cloth-of" [attr.d]="ghost.arms" /><svg:path fill="url(#db-shine)" [attr.d]="ghost.gloss" /></ng-template>
    <ng-template #face><svg:g fill="#1c1a1e"><svg:ellipse cx="-10" cy="-6" rx="5" ry="7.5" /><svg:ellipse cx="10" cy="-6" rx="5" ry="7.5" /><svg:ellipse cx="0" cy="14" rx="7" ry="9.5" /></svg:g><svg:circle fill="#fff" cx="-8.5" cy="-9" r="1.4" /><svg:circle fill="#fff" cx="11.5" cy="-9" r="1.4" /></ng-template>
  `,
  styles: [DOOR_GLASS, `
    :host { display: contents; }
    .doors { opacity: 0.92; }
    :host([data-time='night']) .doors { opacity: 0.86; }
    .vinyl { fill: #141113; stroke: #2a2528; stroke-width: 0.6; }
    :host([data-time='night']) .vinyl { fill: #0b090a; stroke: #171315; }
    :host .doors.gone { opacity: 0; transition: opacity 0.1s; }
    .doors.back-in { animation: door-bats-back 1.2s ease-out; }
    @keyframes door-bats-back { from { opacity: 0; } }
    /* off the glass and INTO the room: in front of the door's frames. Laid out at full size and scaled down to start (Safari
       stretches what grows). Path, growth, fade and tilt are each ONE animation: no stops */
    .fly { position: absolute; inset: 0; overflow: hidden; pointer-events: none; z-index: 1; }
    .fly > svg { position: absolute; }
    .one { position: absolute; width: var(--w); height: var(--h); margin-left: calc(var(--w) / -2); margin-top: calc(var(--h) / -2); rotate: var(--r0);
      animation-name: door-bat-move, door-bat-grow, door-bat-fade, door-bat-tilt; animation-timing-function: cubic-bezier(0.3, 0, 0.7, 0.6), linear, linear, ease-in-out; animation-fill-mode: both; }
    .one svg { width: 100%; height: 100%; overflow: visible; }
    @keyframes door-bat-move { from { translate: 0 0; } to { translate: var(--tx) var(--ty); } }
    @keyframes door-bat-grow { 0% { scale: var(--from); animation-timing-function: cubic-bezier(0.55, 0, 0.85, 0.35); } 85%, 100% { scale: 1; } }
    @keyframes door-bat-fade { 0%, 85% { opacity: 1; } 100% { opacity: 0; } }
    @keyframes door-bat-tilt { from { rotate: var(--r0); } to { rotate: var(--r1); } }
    .wing { transform-box: view-box; transform-origin: 0 -6px; animation: 0.11s ease-in-out infinite alternate; }
    .wing.l { animation-name: door-flap-l; } .wing.r { animation-name: door-flap-r; }
    @keyframes door-flap-l { from { rotate: 28deg; } to { rotate: -34deg; } }
    @keyframes door-flap-r { from { rotate: -28deg; } to { rotate: 34deg; } }
    /* ---- the ghost ---- */
    .defs { position: absolute; }
    .cloth-of { fill: url(#db-sheet); stroke: #b9bec6; stroke-width: 1; }
    text { font: 900 30px 'Arial Rounded MT Bold', 'Trebuchet MS', var(--sans); fill: #ff7a12; stroke: #fff; stroke-width: 3px; paint-order: stroke; letter-spacing: 1px; }
    .doors.boo { opacity: 0.88; }
    .boo svg { filter: brightness(0.93); }
    :host([data-time='evening']) .boo svg { filter: sepia(0.75) saturate(1.9) hue-rotate(-22deg) brightness(0.82); }
    :host([data-time='night']) .boo svg { filter: brightness(0.45) saturate(0.8) sepia(0.12); }
    :host([data-time='dull-afternoon']) .boo svg { filter: brightness(0.7) saturate(0.7); }
    :host([data-time='dull-evening']) .boo svg { filter: sepia(0.5) saturate(1.3) hue-rotate(-14deg) brightness(0.6); }
    .ghost { transition: opacity 0.12s; } .ghost.off { opacity: 0; } .ghost.again { animation: door-bats-back 1s ease-out; }
    /* (at full size from the start, scaled down, as the bats; sways as a whole; the dark face is gone before the sheet is) */
    .coming-ghost { --w: ${100 * BOO.s / 15.36 * NEAR}cqw; position: absolute; width: var(--w); height: calc(var(--w) * 1.12); margin-left: calc(var(--w) / -2); margin-top: calc(var(--w) * -0.45); transform-origin: 50% 40%;
      animation: door-ghost-move 1.9s cubic-bezier(0.35, 0, 0.75, 0.55) both, door-ghost-grow 1.9s cubic-bezier(0.55, 0, 0.85, 0.35) both, door-ghost-fade 1.9s cubic-bezier(0.4, 0, 0.9, 0.6) both; }
    @keyframes door-ghost-move { from { translate: 0 0; } to { translate: 9cqw 22cqw; } }
    @keyframes door-ghost-grow { from { scale: ${1 / NEAR}; } to { scale: 1; } }
    @keyframes door-ghost-fade { from { opacity: 0.95; } to { opacity: 0; } }
    .sway { position: absolute; inset: 0; transform-origin: 50% 49%; animation: door-ghost-sway 1.1s cubic-bezier(0.37, 0, 0.63, 1) infinite alternate; }
    @keyframes door-ghost-sway { from { rotate: ${BOO.r}deg; } to { rotate: -5deg; } }
    .sway svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
    .looks { animation: door-ghost-face 1.9s linear both; }
    @keyframes door-ghost-face { 0%, 45% { opacity: 1; } 75%, 100% { opacity: 0; } }
    :host([data-time$='evening']) .sway svg { filter: sepia(0.35) saturate(1.3) hue-rotate(-15deg) brightness(0.95); }
    :host([data-time='night']) .sway svg { filter: brightness(0.8) saturate(0.7) sepia(0.15); }
  `],
})
export class DoorHalloween {
  /** The room's light. */
  readonly time = input.required<string>();
  readonly open = input(false);
  readonly show = computed(() => seasonalShown('halloween-bat-clings'));
  readonly panels = PANELS;
  readonly bat = BAT;
  readonly flights = signal<Flight[] | null>(null);
  readonly back = signal(false);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  readonly booOn = computed(() => seasonalShown('halloween-boo'));
  readonly boo = BOO;
  readonly ghost = GHOST;
  /** Where the ghost left the glass, while it is on its way. */
  readonly haunt = signal<{ x: number; y: number } | null>(null);
  readonly ghostBack = signal(false);
  private last = 0;
  private lastGhost = 0;
  private howl?: HTMLAudioElement;
  private timer?: ReturnType<typeof setTimeout>;
  private sound?: HTMLAudioElement;

  constructor() { inject(DestroyRef).onDestroy(() => clearTimeout(this.timer)); }

  /** Two taps within 450 ms on any bat, or on the ghost (caught at the document: nothing under it is blocked, the cursor does not change). */
  tap(ev: PointerEvent): void {
    if ((ev.target as Element | null)?.closest?.('button, input, dialog, .time-picker')) return;      // (something lies over the glass there)
    // (the knock on the glass itself: rooms.ts, all glass has it)
    this.ghostTap(ev); this.batTap(ev);
  }

  private batTap(ev: PointerEvent): void {
    if (this.flights() || !this.show()) return;
    const view = this.host.closest('.face')?.getBoundingClientRect(); if (!view) return;
    // (where they are now: the doors may be open. Those gone behind the curtain or past the picture stay out of it)
    const all = Array.from(this.host.querySelectorAll<SVGGElement>('g.bat'), g => ({ g, r: g.getBoundingClientRect() })).filter(({ r }) => { const u = (r.left + r.width / 2 - view.left) / view.width; return u > 0.07 && u < 1; });
    if (!all.some(({ r }) => ev.clientX >= r.left && ev.clientX <= r.right && ev.clientY >= r.top && ev.clientY <= r.bottom)) { this.last = 0; return; }
    const now = performance.now();
    if (now - this.last >= 450) { this.last = now; return; }
    this.last = 0; this.back.set(false);
    const vary = (i: number, of: number[]) => of[i % of.length], k = 100 / view.width;
    const out = all.map(({ g, r }, i): Flight => {
      const s = Number(g.dataset['s']), r0 = Number(g.dataset['r']), x = (r.left + r.width / 2 - view.left) * k, end = vary(i, [11, 13, 10, 14, 12]) / s * 0.9, w = 96 * s / 15.36 * end;
      return { x, y: (r.top + r.height / 2 - view.top) * k, w, h: w * 40 / 96, from: 1 / end, tx: (x - 50) * 1.4 + vary(i, [-7, 4, -2, 9, 5]), ty: vary(i, [31, 38, 28, 36, 32]), r0, r1: r0 * -0.6 + vary(i, [-12, 10, -6, 14, -10]), dur: vary(i, [1.7, 1.9, 1.6, 2, 1.8]), delay: vary(i, [0.05, 0.18, 0, 0.12, 0.26, 0.09, 0.22]), phase: -vary(i, [0.02, 0.07, 0.04, 0, 0.09]) };
    });
    this.flights.set(out);
    this.sound ??= new Audio('/halloween/bat-sounds.mp3'); this.sound.currentTime = 0; this.sound.volume = 0.8; void this.sound.play().catch(() => { /* blocked: silent */ });
    this.timer = setTimeout(() => { this.flights.set(null); this.back.set(true); }, Math.max(...out.map(f => f.dur + f.delay)) * 1000 + 50);
  }

  private ghostTap(ev: PointerEvent): void {
    const g = this.host.querySelector('.ghost'), view = this.host.closest('.face')?.getBoundingClientRect(); if (!g || !view || this.haunt()) return;
    const r = g.getBoundingClientRect(), k = 100 / view.width;
    if (ev.clientX < r.left || ev.clientX > r.right || ev.clientY < r.top || ev.clientY > r.bottom) { this.lastGhost = 0; return; }
    const now = performance.now();
    if (now - this.lastGhost >= 450) { this.lastGhost = now; return; }
    this.lastGhost = 0; this.ghostBack.set(false);
    // (the origin its shape is drawn round: 0.36 of the way down it)
    this.haunt.set({ x: (r.left + r.width / 2 - view.left) * k, y: (r.top + r.height * 0.37 - view.top) * k });
    this.howl ??= new Audio('/halloween/ghost-howl.mp3'); this.howl.currentTime = 0; this.howl.volume = 0.8; void this.howl.play().catch(() => { /* blocked: silent */ });
  }

  /** It has faded away past you; the cling is back on the glass. */
  ghostDone(): void { this.haunt.set(null); this.ghostBack.set(true); }
}
