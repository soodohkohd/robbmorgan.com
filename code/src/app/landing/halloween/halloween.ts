import { ChangeDetectionStrategy, Component, computed, DestroyRef, ElementRef, inject, input, signal, viewChild, effect } from '@angular/core';
import { seasonalShown } from '../../seasonal';

/**
 * Halloween SPIDER WEB + a WALKING SPIDER (tag `halloween-web`).
 * (The bats and the "BOO!" ghost are on the balcony's doors: rooms/door-halloween.ts.)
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
  `,
  styles: `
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
  private lastTap = 0;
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
    if (this.host.closest('.looked-away')) return;          // (looking at another room: the desk's window is not there to be tapped)
    this.spiderTap(ev);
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
