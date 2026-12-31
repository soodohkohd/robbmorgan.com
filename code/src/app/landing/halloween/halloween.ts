import { ChangeDetectionStrategy, Component, computed, DestroyRef, ElementRef, inject, input, signal, viewChild, effect } from '@angular/core';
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
type Phase = 'hub' | 'out' | 'away' | 'back' | 'jump';
const HUB: [number, number] = [1541, 78];
const AWAY: [number, number] = [1556, 96];
const WALK_MS = 5720;
const rand = (lo: number, hi: number) => lo + Math.random() * (hi - lo);

@Component({
  selector: 'app-halloween',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[attr.data-time]': 'time()', '(document:pointerdown)': 'onDocPointer($event)' },
  template: `
    @if (webOn()) {
      <img class="web w1" src="/halloween/web-1.png" alt="" aria-hidden="true" />
      <!-- (the spider is drawn after the webs: in front of the silk) -->
      <img #spider class="spider" [src]="src()" alt="" aria-hidden="true"
           [class.walking]="phase() === 'out' || phase() === 'back'"
           [class.gone]="phase() === 'jump'" [class.back-in]="backIn()"
           [style.left.cqw]="(pos()[0] - 25) * px" [style.top.cqw]="(pos()[1] - 25) * px" />
      <!-- double-click / double-tap the SPIDER itself (not the web): it JUMPS
           at you. Taps are caught at the document and tested against the
           spider's own box, so the glass under it still knocks and the
           cursor never changes. -->
      @if (jump(); as j) {
        <div class="jumper-grade">
          <div class="jumper"
               [style.left.cqw]="(j.x - 25 - 529) * px" [style.top.cqw]="(j.y - 25 - 529) * px"
               [style.--dx]="DRIFT[0] * px + 'cqw'" [style.--dy]="DRIFT[1] * px + 'cqw'"
               (animationend)="$event.target === $event.currentTarget && jumpDone()">
            <!-- solid black behind the legs: no gap ever opens at the hips -->
            <img src="/halloween/spider-jump-under.webp" alt="" aria-hidden="true" />
            @for (l of LEGS; track l.n) {
              <img class="leg" [src]="'/halloween/spider-leg-' + l.n + '.webp'" alt="" aria-hidden="true"
                   [style.transform-origin]="l.hx + '% ' + l.hy + '%'"
                   [style.--swing]="l.swing + 'deg'" [style.animation-delay]="l.delay + 's'" />
            }
            <img class="leg-body" src="/halloween/spider-jump-body.webp" alt="" aria-hidden="true" />
          </div>
        </div>
      }
    }
    @if (batClingsOn()) {
      <!-- bat window clings: black vinyl silhouettes, the strip above the monitor -->
      <svg class="bat-clings" viewBox="0 0 1670 941" preserveAspectRatio="none" aria-hidden="true"
           [class.gone]="batsFlying()" [class.back-in]="batsBack()">
        <defs>
          <linearGradient id="bc-gloss" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="#fff" stop-opacity="0.22" />
            <stop offset="0.45" stop-color="#fff" stop-opacity="0" />
          </linearGradient>
        </defs>
        @for (b of batClings; track $index) {
          <g class="bat" [attr.transform]="'translate(' + b.x + ' ' + b.y + ') rotate(' + b.r + ') scale(' + b.s + ')'">
            <path class="bat-vinyl" [attr.d]="batPath" />
            <path fill="url(#bc-gloss)" [attr.d]="batPath" />
          </g>
        }
      </svg>
      @if (batsFlying()) {
        <!-- double-click any bat: they ALL peel off the glass, flapping, and
             fly at the viewer, fanning out, growing, fading as they pass -->
        <div class="bats-fly" aria-hidden="true">
          <svg class="bat-defs" width="0" height="0">
            <clipPath id="bat-wl"><rect x="-50" y="-30" width="47" height="60" /></clipPath>
            <clipPath id="bat-wr"><rect x="3" y="-30" width="47" height="60" /></clipPath>
            <clipPath id="bat-bd"><rect x="-5" y="-30" width="10" height="60" /></clipPath>
          </svg>
          @for (f of batFlights; track $index) {
            <div class="bat-fly"
                 [style.left.cqw]="f.x * px" [style.top.cqw]="f.y * px"
                 [style.--w]="96 * f.s * px + 'cqw'" [style.--h]="40 * f.s * px + 'cqw'"
                 [style.--tx]="f.tx * px + 'cqw'" [style.--ty]="f.ty * px + 'cqw'" [style.--end]="f.end"
                 [style.--r0]="f.r + 'deg'" [style.--r1]="f.r1 + 'deg'"
                 [style.animation-duration]="f.dur + 's'" [style.animation-delay]="f.delay + 's'">
              <svg viewBox="-48 -22 96 40">
                <g class="wing wl" [style.animation-delay]="f.phase + 's'"><path class="bat-vinyl" [attr.d]="batPath" clip-path="url(#bat-wl)" /></g>
                <g class="wing wr" [style.animation-delay]="f.phase + 's'"><path class="bat-vinyl" [attr.d]="batPath" clip-path="url(#bat-wr)" /></g>
                <path class="bat-vinyl" [attr.d]="batPath" clip-path="url(#bat-bd)" />
              </svg>
            </div>
          }
        </div>
      }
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
        <!-- the ghost leaves the glass when double-clicked (the BOO! stays) -->
        <g #ghost class="ghost-cling" [class.gone]="ghostFlying()" [class.back-in]="ghostBack()"
           transform="translate(418 128) rotate(6)">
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
      @if (ghostFlying()) {
        <!-- double-click the ghost: it peels off the glass and comes AT you,
             howling, swelling as it nears, and fades away without stopping -->
        <div class="ghost-fly-grade">
          <svg class="ghost-fly" viewBox="-50 -45 100 112" aria-hidden="true"
               (animationend)="$event.animationName.includes('ghost-move') && ghostDone()">
            <g>
              <path class="ghost" d="M-30,62 L-30,6 C-30,-22 -14,-38 0,-38 C14,-38 30,-22 30,6 L30,62 C24,54 18,54 13,62 C8,54 2,54 -3,62 C-8,54 -14,54 -19,62 C-23,55 -27,56 -30,62 Z" />
              <path class="ghost-arm" d="M-29,14 C-40,10 -46,2 -44,-6 C-40,0 -34,4 -29,4 Z" />
              <path class="ghost-arm" d="M29,14 C40,8 44,0 42,-8 C38,-2 33,2 29,4 Z" />
              <path fill="url(#boo-gloss)" d="M-30,62 L-30,6 C-30,-22 -14,-38 0,-38 C14,-38 30,-22 30,6 L30,62 Z" />
              <ellipse class="face" cx="-10" cy="-6" rx="5" ry="7.5" />
              <ellipse class="face" cx="10" cy="-6" rx="5" ry="7.5" />
              <ellipse class="face" cx="0" cy="14" rx="7" ry="9.5" />
              <circle fill="#fff" cx="-8.5" cy="-9" r="1.4" /><circle fill="#fff" cx="11.5" cy="-9" r="1.4" />
            </g>
          </svg>
        </div>
      }
    }
  `,
  styles: `
    .bat-clings { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; opacity: 0.92; }
    .bat-vinyl { fill: #141113; stroke: #2a2528; stroke-width: 0.6; }
    :host([data-time='night']) .bat-clings { opacity: 0.75; }
    .bat-clings.gone { opacity: 0; transition: opacity 0.1s; }
    .bat-clings.back-in { animation: bats-back-in 1.2s ease-out; }
    @keyframes bats-back-in { from { opacity: 0; } }
    .bats-fly { position: absolute; inset: 0; pointer-events: none; z-index: 150; }
    .bat-defs { position: absolute; }
    /* one bat: centred on its cling, same size + tilt, then off the glass and
       at the viewer -- path, growth and fade each ONE smooth animation */
    .bat-fly {
      position: absolute;
      width: var(--w); height: var(--h);
      margin-left: calc(var(--w) / -2); margin-top: calc(var(--h) / -2);
      rotate: var(--r0);
      animation-name: bat-move, bat-grow, bat-fade, bat-tilt;
      animation-timing-function: cubic-bezier(0.3, 0, 0.7, 0.6), linear, linear, ease-in-out;
      animation-fill-mode: both;
    }
    .bat-fly svg { width: 100%; height: 100%; overflow: visible; }
    @keyframes bat-move { from { translate: 0 0; } to { translate: var(--tx) var(--ty); } }
    /* solid black until it reaches full size (85%), THEN it fades, still flying */
    @keyframes bat-grow { 0% { scale: 1; animation-timing-function: cubic-bezier(0.55, 0, 0.85, 0.35); } 85%, 100% { scale: var(--end); } }
    @keyframes bat-fade { 0%, 85% { opacity: 1; } 100% { opacity: 0; } }
    @keyframes bat-tilt { from { rotate: var(--r0); } to { rotate: var(--r1); } }
    /* the wings flap at the shoulders, fast */
    .wing { transform-box: view-box; transform-origin: 0 -6px; animation: 0.11s ease-in-out infinite alternate; }
    .wl { animation-name: bat-flap-l; }
    .wr { animation-name: bat-flap-r; }
    @keyframes bat-flap-l { from { rotate: 28deg; } to { rotate: -34deg; } }
    @keyframes bat-flap-r { from { rotate: -28deg; } to { rotate: 34deg; } }
    .boo { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; opacity: 0.88; }
    .ghost, .ghost-arm { fill: url(#boo-body); stroke: #b9bec6; stroke-width: 1; }
    .face { fill: #1c1a1e; }
    .boo-text {
      font: 900 30px 'Arial Rounded MT Bold', 'Trebuchet MS', var(--sans);
      fill: #ff7a12; stroke: #fff; stroke-width: 3px; paint-order: stroke; letter-spacing: 1px;
    }
    :host([data-time='evening']) .boo { filter: sepia(0.75) saturate(1.9) hue-rotate(-22deg) brightness(0.82); }
    :host([data-time='night']) .boo { filter: brightness(0.45) saturate(0.8); opacity: 0.8; }
    .ghost-cling { transition: opacity 0.12s; }
    .ghost-cling.gone { opacity: 0; }
    .ghost-cling.back-in { animation: ghost-back-in 1s ease-out; }
    @keyframes ghost-back-in { from { opacity: 0; } to { opacity: 1; } }
    /* the flying ghost: 100 x 112 scene px box on the cling (418, 128), off
       the glass and into the room toward the viewer (down and right, to the
       middle of the screen), growing ~13x, swaying, see-through and glowing,
       fading out as it passes; never stops */
    .ghost-fly-grade { position: absolute; inset: 0; pointer-events: none; z-index: 150; }
    .ghost-fly {
      position: absolute;
      left: calc(368 * 0.05988cqw); top: calc(83 * 0.05988cqw);
      width: calc(100 * 0.05988cqw); height: calc(112 * 0.05988cqw);
      overflow: visible;
      transform-origin: 50% 40%;
      filter: drop-shadow(0 0 0.25cqw rgba(225, 235, 255, 0.85));
      /* SMOOTH: path, growth and fade are each ONE continuous animation (no
         intermediate keyframes, which eased to a halt at every stop) */
      animation:
        ghost-move 1.9s cubic-bezier(0.35, 0, 0.75, 0.55) forwards,
        ghost-grow 1.9s cubic-bezier(0.55, 0, 0.85, 0.35) forwards,
        ghost-fade 1.9s cubic-bezier(0.4, 0, 0.9, 0.6) forwards;
    }
    @keyframes ghost-move { from { translate: 0 0; } to { translate: calc(400 * 0.05988cqw) calc(400 * 0.05988cqw); } }
    @keyframes ghost-grow { from { scale: 1; } to { scale: 14; } }
    @keyframes ghost-fade { from { opacity: 0.95; } to { opacity: 0; } }
    /* a gentle, continuous sway (sine-paced, never holding at the ends) */
    .ghost-fly g { animation: ghost-sway 1.1s cubic-bezier(0.37, 0, 0.63, 1) infinite alternate; transform-origin: 0 10px; transform-box: view-box; }
    @keyframes ghost-sway { from { rotate: 6deg; } to { rotate: -5deg; } }   /* starts at the cling's 6 deg tilt */
    /* the dark face fades out AHEAD of the body (it read as floating blobs) */
    .ghost-fly .face { animation: ghost-face-fade 1.9s linear forwards; }
    @keyframes ghost-face-fade { 0%, 45% { opacity: 1; } 75%, 100% { opacity: 0; } }
    :host([data-time='evening']) .ghost-fly-grade { filter: sepia(0.35) saturate(1.3) hue-rotate(-15deg) brightness(0.95); }
    :host([data-time='night']) .ghost-fly-grade { filter: brightness(0.8) saturate(0.7) hue-rotate(180deg) sepia(0.15); }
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
    .spider.gone { opacity: 0; }
    .spider.back-in { animation: spider-back-in 0.9s ease-out; }
    @keyframes spider-back-in { from { opacity: 0; } to { opacity: 1; } }
    /* THE JUMP: the spider crouches, then lunges at the viewer, accelerating
       and swelling until it fills the screen, tilting and blurring as it gets
       too close to focus; it's gone at its largest. In front of everything
       in the scene (it's coming INTO the room). */
    .jumper-grade { position: absolute; inset: 0; pointer-events: none; z-index: 150; }
    .jumper {
      position: absolute;
      /* LAID OUT AT ITS FULL, FINAL SIZE (24 x 46 scene px) and scaled DOWN to start: it used to be 46 px scaled UP 24
         times, and Safari draws an element once at its laid-out size and stretches that picture, so the spider filling
         the screen was a 46-px picture blown up: a blur (Robb, Dec 22 2026). Same centre, same motion: every scale
         in the keyframes is the old one divided by 24, and left / top are moved out by half the extra size (529). */
      width: calc(1104 * 0.05988cqw); height: calc(1104 * 0.05988cqw);
      transform-origin: 50% 50%;
      animation: spider-jump 2.05s linear forwards;
    }
    .jumper img { position: absolute; inset: 0; width: 100%; height: 100%; }
    /* the legs flail around their hips the whole time (alternating gait) */
    .leg { animation: leg-flail 0.1s ease-in-out infinite alternate; }
    @keyframes leg-flail {
      from { transform: rotate(calc(var(--swing) * -1)); }
      to   { transform: rotate(var(--swing)); }
    }
    /* FAST lunge (0.42 s): a 60 ms crouch, then straight out at the viewer,
       swelling (roughly exponentially) and drifting a little left and down;
       then it HOLDS at its closest for ~1.5 s, twitching, and is gone. */
    @keyframes spider-jump {
      0%    { transform: translate(0, 0) scale(0.0417) rotate(0deg); }
      3%    { transform: translate(0, 0.1cqw) scale(0.0333, 0.0292) rotate(5deg); }
      8.2%  { transform: translate(calc(var(--dx) * 0.12), calc(var(--dy) * 0.12)) scale(0.1) rotate(-2deg); }
      12.7% { transform: translate(calc(var(--dx) * 0.35), calc(var(--dy) * 0.35)) scale(0.25) rotate(-5deg); }
      16.4% { transform: translate(calc(var(--dx) * 0.68), calc(var(--dy) * 0.68)) scale(0.5417) rotate(-8deg); }
      20.5% { transform: translate(var(--dx), var(--dy)) scale(1) rotate(-10deg); opacity: 1; }
      22%   { transform: translate(var(--dx), var(--dy)) scale(1.025) rotate(-9deg); }
      40%   { transform: translate(var(--dx), calc(var(--dy) + 0.2cqw)) scale(1.0083) rotate(-11deg); }
      60%   { transform: translate(var(--dx), var(--dy)) scale(1.0333) rotate(-9.5deg); }
      80%   { transform: translate(var(--dx), calc(var(--dy) + 0.15cqw)) scale(1.0167) rotate(-10.5deg); }
      96%   { transform: translate(var(--dx), var(--dy)) scale(1.0417) rotate(-10deg); opacity: 1; }
      100%  { transform: translate(var(--dx), var(--dy)) scale(1.0833) rotate(-10deg); opacity: 0; }
    }
    :host([data-time='evening']) .jumper-grade { filter: sepia(0.8) saturate(2.1) hue-rotate(-24deg) brightness(0.74) contrast(0.95); }
    :host([data-time='night']) .jumper-grade { filter: brightness(0.55) saturate(0.6); }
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
  /** The bats' flight at the viewer (scene px): each from its cling, fanning
   *  out and down past the camera; staggered, slightly different speeds. */
  readonly batFlights = this.batClings.map((b, i) => ({
    x: b.x, y: b.y, s: b.s, r: b.r,
    tx: (b.x - 835) * 1.4 + [-120, 60, -40, 150, 90][i],
    ty: [520, 640, 470, 600, 540][i],
    end: [11, 13, 10, 14, 12][i] / b.s * 0.9,
    r1: b.r * -0.6 + [-12, 10, -6, 14, -10][i],
    dur: [1.7, 1.9, 1.6, 2.0, 1.8][i],
    delay: [0.05, 0.18, 0, 0.12, 0.26][i],
    phase: [-0.02, -0.07, -0.04, 0, -0.09][i],
  }));
  readonly batsFlying = signal(false);
  readonly batsBack = signal(false);
  private lastBatTap = 0;
  private readonly host = inject(ElementRef).nativeElement as HTMLElement;
  readonly phase = signal<Phase>('hub');
  /** The jump comes OUT at the viewer from the web and DOWN, ending centred on
   *  the right half of the screen, big enough to fill it (scene px offset from
   *  the hub, reached at its largest). */
  readonly DRIFT: [number, number] = [-290, 392];
  readonly jump = signal<{ x: number; y: number } | null>(null);
  readonly backIn = signal(false);
  /** The 8 leg layers of the jump sprite (make-spider-jump.py): hip in % of
   *  the sprite, swing in deg, phase (an alternating gait: l1 r2 l3 r4 vs the rest). */
  readonly LEGS = [
    { n: 'l1', hx: 40.9, hy: 37.2, swing: 14, delay: 0 },
    { n: 'r1', hx: 58.6, hy: 37.2, swing: -14, delay: -0.05 },
    { n: 'l2', hx: 41.9, hy: 39.4, swing: 12, delay: -0.05 },
    { n: 'r2', hx: 57.8, hy: 39.4, swing: -12, delay: 0 },
    { n: 'l3', hx: 41.4, hy: 42.7, swing: 12, delay: 0 },
    { n: 'r3', hx: 58.3, hy: 42.7, swing: -12, delay: -0.05 },
    { n: 'l4', hx: 42.5, hy: 46.9, swing: 10, delay: -0.05 },
    { n: 'r4', hx: 57.0, hy: 46.9, swing: -10, delay: 0 },
  ];
  private scream?: HTMLAudioElement;
  private howl?: HTMLAudioElement;
  private batSound?: HTMLAudioElement;
  private lastTap = 0;
  private lastGhostTap = 0;
  readonly ghostFlying = signal(false);
  readonly ghostBack = signal(false);
  private readonly ghostEl = viewChild<ElementRef<SVGGElement>>('ghost');
  private readonly spiderEl = viewChild<ElementRef<HTMLImageElement>>('spider');
  private readonly n = signal(0);
  readonly pos = computed<[number, number]>(() => {
    const p = this.phase();
    return p === 'hub' || p === 'back' || p === 'jump' ? HUB : AWAY;
  });
  readonly src = computed(() => {
    const p = this.phase(), n = this.n();
    return p === 'out' ? `/halloween/spider-walk.webp?n=${n}`
      : p === 'back' ? `/halloween/spider-walk-back.webp?n=${n}`
      : p === 'away' ? '/halloween/spider-b.png' : '/halloween/spider-a.png';
  });
  private timer?: ReturnType<typeof setTimeout>;

  constructor() {
    // (only while the web hangs there: fetched for every visitor all year round, it was half a megabyte before the desk showed)
    let warm = false;
    effect(() => {
      if (warm || !this.webOn()) return;
      warm = true;
      for (const f of ['spider-a.png', 'spider-b.png', 'spider-walk.webp', 'spider-walk-back.webp', 'spider-jump-body.webp', 'spider-jump-under.webp', ...['l1', 'r1', 'l2', 'r2', 'l3', 'r3', 'l4', 'r4'].map(l => `spider-leg-${l}.webp`)]) new Image().src = `/halloween/${f}`;
    });
    const reduce = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!reduce) this.later(rand(6000, 14000), () => this.walk('out'));
    inject(DestroyRef).onDestroy(() => clearTimeout(this.timer));
  }

  private later(ms: number, fn: () => void): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(fn, ms);
  }

  /** Two taps / clicks within 450 ms on the spider: it jumps at you. Caught
   *  at the document (the glass under it still gets them and knocks). */
  onDocPointer(ev: PointerEvent): void {
    this.ghostTap(ev);
    this.batTap(ev);
    this.spiderTap(ev);
  }

  /** Two taps within 450 ms on the BOO ghost cling: it flies at you, howling. */
  private ghostTap(ev: PointerEvent): void {
    const g = this.ghostEl()?.nativeElement;
    if (!g || this.ghostFlying()) return;
    const r = g.getBoundingClientRect();
    if (ev.clientX < r.left || ev.clientX > r.right || ev.clientY < r.top || ev.clientY > r.bottom) { this.lastGhostTap = 0; return; }
    const now = performance.now();
    if (now - this.lastGhostTap < 450) {
      this.lastGhostTap = 0;
      this.ghostBack.set(false);
      this.ghostFlying.set(true);
      // a synthesized howl (artifacts/halloween/make-ghost-howl.py)
      this.howl ??= new Audio('/halloween/ghost-howl.mp3');
      this.howl.currentTime = 0;
      this.howl.volume = 0.8;
      void this.howl.play().catch(() => { /* blocked: silent */ });
    } else this.lastGhostTap = now;
  }

  /** Two taps within 450 ms on ANY bat cling: all of them fly at you. */
  private batTap(ev: PointerEvent): void {
    if (this.batsFlying()) return;
    const hit = Array.from(this.host.querySelectorAll('.bat-clings g.bat'))
      .some(g => { const r = g.getBoundingClientRect(); return ev.clientX >= r.left && ev.clientX <= r.right && ev.clientY >= r.top && ev.clientY <= r.bottom; });
    if (!hit) { this.lastBatTap = 0; return; }
    const now = performance.now();
    if (now - this.lastBatTap < 450) {
      this.lastBatTap = 0;
      this.batsBack.set(false);
      this.batsFlying.set(true);
      // squeaks + wing flutter (synthesized, artifacts/halloween/make-bat-sounds.py)
      this.batSound ??= new Audio('/halloween/bat-sounds.mp3');
      this.batSound.currentTime = 0;
      this.batSound.volume = 0.8;
      void this.batSound.play().catch(() => { /* blocked: silent */ });
      const end = Math.max(...this.batFlights.map(f => f.dur + f.delay)) * 1000;
      setTimeout(() => { this.batsFlying.set(false); this.batsBack.set(true); }, end + 50);
    } else this.lastBatTap = now;
  }

  /** It has faded away past you; the cling is back on the glass. */
  ghostDone(): void {
    this.ghostFlying.set(false);
    this.ghostBack.set(true);
  }

  private spiderTap(ev: PointerEvent): void {
    const el = this.spiderEl()?.nativeElement;
    if (!el || this.phase() === 'jump') return;
    // the spider's own body + legs: the middle ~76% of its 50 px frame
    const b = el.getBoundingClientRect(), m = b.width * 0.12;
    const r = { left: b.left + m, right: b.right - m, top: b.top + m, bottom: b.bottom - m };
    if (ev.clientX < r.left || ev.clientX > r.right || ev.clientY < r.top || ev.clientY > r.bottom) { this.lastTap = 0; return; }
    const now = performance.now();
    if (now - this.lastTap < 450 && this.phase() !== 'jump') { this.lastTap = 0; this.startJump(); }
    else this.lastTap = now;
  }

  private startJump(): void {
    const el = this.spiderEl()?.nativeElement;
    const scene = el?.closest('.scene') as HTMLElement | null;
    if (!el || !scene) return;
    // where it is right now (it may be mid-walk), in scene px
    const r = el.getBoundingClientRect(), sr = scene.getBoundingClientRect();
    const k = 1670 / sr.width;
    const x = (r.left + r.width / 2 - sr.left) * k, y = (r.top + r.height / 2 - sr.top) * k;
    clearTimeout(this.timer);
    this.backIn.set(false);
    this.jump.set({ x, y });
    // a scream (public domain, artifacts/halloween/SOURCES.md); the double
    // tap is a user gesture, so the browser lets it play
    this.scream ??= new Audio('/halloween/scream.mp3');
    this.scream.currentTime = 0;
    this.scream.volume = 0.85;
    void this.scream.play().catch(() => { /* blocked: silent jump */ });
    this.phase.set('jump');
  }

  /** At its largest it's gone; the spider is back at the hub of its web. */
  jumpDone(): void {
    this.jump.set(null);
    this.phase.set('hub');
    this.backIn.set(true);
    this.later(rand(15000, 30000), () => this.walk('out'));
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
