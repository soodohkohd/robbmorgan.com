import { ChangeDetectorRef, Component, DestroyRef, ElementRef, computed, effect, inject, input, isDevMode, output, signal, untracked, viewChild } from '@angular/core';
import { AmbientAudioService } from '../../ambient-audio.service';
import { Analytics } from '../../analytics.service';
import type { TimeOfDay } from '../landing';
import { seasonalShown } from '../../seasonal';
import { dodgeOn, flashOn, type Weather, type WorldStrike } from '../weather/weather';
import { doorsOpen, setOpenAir } from '../open-air';
import { ROOM } from './air.data';
import { RailLights } from '../holiday-lights/rail-lights';
import { ShamrockClings } from '../shamrock-clings/shamrock-clings';
import { BalconyRain } from './balcony-rain';
import { DoorHalloween } from './door-halloween';
import { Globe, spinning } from './globe';
import { HouseMap } from './house-map';
import { Outside } from './outside';
import { Plants } from './plants';
import { RoofGarland } from './roof-garland';
import { RoomMusic } from './room-music';
import { knock } from '../knock';
import { wakeLayers } from '../scene-clock';
import { cards, isTap, phoneWide } from '../screen';
import { LAMPS, VIEWS, onGlass, isDesk, same, turned, type Look, type Room, type Dir, type Thing } from './rooms.data';

/* Look round from the desk, and walk through the open doors.
 *
 * The desk scene stays exactly what it was: it is the west side of the office. This component lies over it, shows the other
 * sides, and TURNS between them: each side is a face of a cube with the camera in its middle (90 degrees wide, so the
 * middle is half a width from each), and a turn swings the leaving and the coming face round that point together. The
 * transforms run on the compositor (Web Animations), the desk's own moving parts included.
 *
 * Where you are looking is module scope: a certificate opened from the wall comes back to the wall, not to the desk. */
const look = signal<Look>(devLook() ?? { room: 'office', dir: 'w' });
/** Is the visitor at the desk itself (not looking elsewhere, not on the way)? The desk's own keys and taps ask this. */
/** The views that have shown what can be tapped in them. */
const hinted = new Set<string>();
export const atDesk = computed(() => isDesk(look()));
/** In the office at all, whichever way they look: what lies on the desk is heard there and nowhere else. */
export const inOffice = computed(() => look().room === 'office');
/** The map lies over everything: the desk's keys are off. */
export const mapOpen = signal(false);

/** The views that show the kitchen island's Christmas things (make-trees.py). */
const XMAS = new Set(['living-e', 'office-n', 'kitchen-w', 'balcony-e']);
const TURN_MS = 950, ROUND_MS = 1500, WALK_MS = 1250, OUT_MS = 1900, JUMP_MS = 650;
/** The horizon (the eye's own height), in % down each view: the turn swings round it. At the desk the visitor looks a little
 *  DOWN; the office's side views are taken from the very same spot and reach further down than they show, so in a turn
 *  they meet the desk with the horizons level (desk edge, window post and sea run straight on) and the eyes come up on the way. */
const level = (l: Look): number => isDesk(l) ? 19300 / 941 : l.room === 'office' ? 33000 / 941 : 42;

/** Dev only: ?look=living-n */
function devLook(): Look | null {
  const m = isDevMode() && typeof location !== 'undefined' ? /[?&]look=(office|living|music|bed|kitchen|balcony)-([nesw])/.exec(location.search) : null;
  return m ? { room: m[1] as Room, dir: m[2] as Dir } : null;
}
const wait = (ms: number) => new Promise<void>(r => setTimeout(r, ms));

@Component({
  selector: 'app-rooms',
  imports: [BalconyRain, RailLights, Globe, HouseMap, Outside, Plants, RoofGarland, ShamrockClings, DoorHalloween],
  template: `
    <div class="above" [style.--strip]="above()"></div>
    <div class="faces" [style.--lit]="lit()" [class.storm]="weather() === 'storm'" [class.night]="time() === 'night'">
      @for (f of faces(); track f.id) {
        <div class="face" [class.coming]="f.coming" [attr.data-face]="f.id">
          <!-- (the balcony's view lies BEHIND the room's picture, which is cut out; the window beside the desk is laid over its own) -->
          @if (f.id === 'living-w') { <app-outside view="balcony" [time]="time()" [weather]="weather()" [stars]="stars()" [whole]="stepping()" /><app-balcony-rain from="living-w" [behind]="true" [time]="time()" [weather]="weather()" /> }
          @if (f.id === 'kitchen-w') { <app-outside view="balcony" [time]="time()" [weather]="weather()" [stars]="stars()" /><app-balcony-rain from="kitchen-w" [behind]="true" [time]="time()" [weather]="weather()" /> }
          @if (f.id === 'bed-w') { <app-outside view="bed" [time]="time()" [weather]="weather()" [stars]="stars()" /> }
          <!-- (at the balcony's rail; the lights along it hang on its far side, behind its picture) -->
          @if (f.id === 'balcony-w') { <app-outside view="rail" [time]="time()" [weather]="weather()" [stars]="stars()" /><app-rail-lights from="w" /><app-balcony-rain from="balcony-w" [behind]="true" [time]="time()" [weather]="weather()" /> }
          @if (f.id === 'balcony-n') { <app-outside view="north" [time]="time()" [weather]="weather()" [stars]="stars()" /><app-rail-lights from="n" /><app-balcony-rain from="balcony-n" [behind]="true" [time]="time()" [weather]="weather()" /> }
          @if (f.id === 'balcony-s') { <app-outside view="hillside" [time]="time()" [weather]="weather()" [stars]="stars()" /><app-rail-lights from="s" /><app-balcony-rain from="balcony-s" [behind]="true" [time]="time()" [weather]="weather()" /> }
          @for (src of f.pics; track src) { <img [src]="src" alt="" draggable="false" /> }
          <!-- rain on the balcony itself: its rail, the front of its floor -->
          @switch (f.id) { @case ('living-w') { <app-balcony-rain from="living-w" [time]="time()" [weather]="weather()" /> } @case ('balcony-w') { <app-balcony-rain from="balcony-w" [time]="time()" [weather]="weather()" /> } @case ('balcony-n') { <app-balcony-rain from="balcony-n" [time]="time()" [weather]="weather()" /> } @case ('balcony-s') { <app-balcony-rain from="balcony-s" [time]="time()" [weather]="weather()" /> } }
          <!-- (the kitchen island's glass trees go out with the lamps; UNDER the dark of the dip) -->
          @if (weather() === 'storm' && f.xmas && (time() === 'evening' || time() === 'night')) { <img class="treeless" [src]="'/rooms/' + f.id + '-xmas-off-' + light() + '.webp'" alt="" /> }
          @if (f.id === 'office-n') { <app-outside view="pane" [time]="time()" [weather]="weather()" [stars]="stars()" /> }
          @if (f.id === 'music-s') { <app-outside view="south" [time]="time()" [weather]="weather()" [stars]="stars()" /> }
          @if (f.id === 'bed-s') { <app-globe [light]="light()" /> }
          <!-- the balcony as it is seen from the kitchen: the same live things, each plane of it smaller by its distance (both eyes look west: a scale about one
               point is exact), cut to what the picture leaves open of it -->
          @if (f.id === 'kitchen-w') {
            <div class="far">
              <div class="plane rail"><app-roof-garland [light]="light()" [windy]="weather() === 'wind' || weather() === 'storm'" /><app-rail-lights /></div>
              <div class="plane pots"><app-plants [time]="light()" [windy]="weather() === 'wind' || weather() === 'storm'" /></div>
              <div class="stiles" [class.open]="doorsOpen()"><s></s><s></s></div>
              <div class="plane glass-doors"><app-door-halloween [open]="doorsOpen()" [time]="light()" /><app-shamrock-clings [doors]="true" [open]="doorsOpen()" [time]="light()" /></div>
            </div>
          }
          <!-- the record turns while a song plays: its label, and the marks on the vinyl (the shine on it stays where the light is) -->
          @if (f.id === 'music-e') { <div class="record" [class.on]="music.playing()"><i><svg viewBox="-50 -50 100 100" aria-hidden="true"><circle r="48.5" /><path d="M-9 -13.6h18M-6 -11.4h12M-5.5 9.8h11M-8 12.2h16M-13 .4h4.6M9 .4h4.2" /><path class="v" d="M21 -9L42 -18M-17 25L-20.5 30M-30 -13L-34.5 -15M8 -33L8.6 -39M30 20L33 22" /></svg></i></div> }
          @if (f.id === 'living-w') {
            <app-roof-garland [light]="light()" [windy]="weather() === 'wind' || weather() === 'storm'" />
            <app-rail-lights />
            <app-plants [time]="light()" [windy]="weather() === 'wind' || weather() === 'storm'" />
            <div class="doors" [class.open]="doorsOpen()"><s class="l" [style.background-image]="'url(/rooms/doors-' + light() + '.webp)'"></s><s class="r" [style.background-image]="'url(/rooms/doors-' + light() + '.webp)'"></s></div>
            <app-door-halloween [open]="doorsOpen()" [time]="light()" />
            <app-shamrock-clings [doors]="true" [open]="doorsOpen()" [time]="light()" />
          }
          @if (f.id === 'office-e' && glow()) { <img class="glow" src="/rooms/novels-glow.webp" alt="" (animationend)="glow.set(false)" /> }
          <i class="mul"><b></b></i><i class="dodge"><b></b></i>
          <u class="strike"></u><u class="dark"></u>
          @if (weather() === 'storm') { @for (l of lamps(f.id); track $index) { <em class="out" [style.left.%]="l[0]" [style.top.%]="l[1]" [style.width.%]="l[2]"></em> } }
          <!-- a strike: this view's own things lit by it, through its real windows, with their shadows (make-flash.py) -->
          @if (weather() === 'storm') { <img class="flash" [src]="'/rooms/flash-' + f.id + (f.xmas ? '-xmas' : '') + '.webp'" alt="" /> }
          @if (!busy()) {
            @for (t of f.things; track t.key) {
              <button type="button" class="thing" [class.shut]="t.shut" [class.bare]="t.doors" [class.spin]="t.spin" [class.spinning]="t.spin && spinning()" [class.shaped]="t.shape" [attr.data-thing]="t.key" [attr.aria-label]="t.label + (t.doors ? (doorsOpen() ? ': close' : ': open') : t.shut ? ' (closed)' : t.href ? ' (opens in a new tab)' : t.song !== undefined ? ': play' : '')"
                [style.left.%]="t.box[0]" [style.top.%]="t.box[1]" [style.width.%]="t.box[2]" [style.height.%]="t.box[3]" (pointerdown)="t.spin && globe()?.grab($event)" (click)="use(t, $event)">
                @if (t.shape) { <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><polygon [attr.points]="t.shape" /></svg> }
                <span>{{ t.doors ? (doorsOpen() ? 'Close the doors' : 'Open the doors') : t.deck ? (music.playing() ? 'Stop the music' : 'Play') : t.label }}</span>
              </button>
            }
          }
        </div>
      }
    </div>
    <div class="edge" [class.on]="!atDesk() && !busy()"></div>
    @if (enabled()) {
      <button type="button" class="turn left" [class.busy]="busy()" [attr.aria-label]="'Look left: ' + names().left" (click)="turn(-1)">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 4.5 7.5 12l7.5 7.5" /></svg><span>{{ names().left }}</span>
      </button>
      <button type="button" class="turn right" [class.busy]="busy()" [attr.aria-label]="'Look right: ' + names().right" (click)="turn(1)">
        <span>{{ names().right }}</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4.5l7.5 7.5L9 19.5" /></svg>
      </button>
      <button type="button" class="map" [class.busy]="busy()" aria-haspopup="dialog" (click)="openMap()">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 4h17v16h-17zM3.5 13H9M12 13h1.5V20M13.5 4v5M13.5 9H16M19 9h1.5" /></svg><span>Map</span>
      </button>
      <button type="button" class="map scene-btn" [class.busy]="busy()" aria-haspopup="dialog" (click)="scene.emit()">
        <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9.5" cy="9" r="3.6" /><path d="M9.5 2.4v1.2M2.9 9h1.2M4.8 4.3l.9.9M14.2 4.3l-.9.9M4.8 13.7l.9-.9M10.6 20.5h7.2a3.2 3.2 0 0 0 .5-6.35 4.6 4.6 0 0 0-8.7 1.2 2.6 2.6 0 0 0 1 5.15z" /></svg><span>Scene</span>
      </button>
    }
    @if (mapOpen()) { <app-house-map [at]="here()" (jump)="mapJump($event)" (closed)="mapOpen.set(false)" /> }
    <p class="sr" aria-live="polite">{{ said() }}</p>
  `,
  styleUrl: './rooms.scss',
  host: { '(pointerdown)': 'onTap($event)', '(click)': 'onTap($event)', '(document:keydown)': 'onKey($event)', '[class.away]': '!atDesk() || busy()' },
})
export class Rooms {
  time = input.required<TimeOfDay>();
  weather = input.required<Weather>();
  /** The picker's time (minutes) or null = live, for the stars. */
  stars = input<number | null>(null);
  /** The sun has set: from here on none of it lies on the walls, however golden the sky still is. */
  sunDown = input(false);
  /** The desk has loaded: the arrows may show, and the views beside it can be fetched. */
  ready = input(false);
  /** Something of the desk's own is open on top (picker, terminal, debug tools). */
  blocked = input(false);
  /** Open the scene picker (time, weather, season). */
  scene = output<void>();
  /** Open a section page. */
  go = output<string>();

  private host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private analytics = inject(Analytics);
  private cdr = inject(ChangeDetectorRef);
  /** Show for so long what can be tapped (a phone on its side only). */
  private hint: ((ms: number) => void) | null = null;
  private radio = inject(AmbientAudioService);
  protected music = inject(RoomMusic);
  protected globe = viewChild(Globe);
  protected spinning = spinning;
  protected atDesk = atDesk;
  protected mapOpen = mapOpen;
  protected doorsOpen = doorsOpen;
  protected here = look.asReadonly();
  protected busy = signal(false);
  /** On the way out to the balcony's rail. */
  protected stepping = signal(false);
  protected said = signal('');
  /** The faces being turned or walked to (a half-turn passes one on the way), while on the way. */
  private coming = signal<readonly Look[]>([]);
  protected enabled = computed(() => !this.blocked() && (this.ready() || !atDesk()));
  protected names = computed(() => {
    const n = (by: 1 | -1) => { const l = turned(look(), by); return VIEWS[l.room][l.dir].name; };
    return { left: n(-1), right: n(1) };
  });

  /** Per view, the picture on show and, while a new time of day dissolves in over it, the one before. */
  private last: Record<string, string[]> = {};
  private onShow = new Set<string>();
  protected faces = computed(() => {
    const time = this.time(), list = [look(), ...this.coming()].filter(l => !isDesk(l));
    const all = list.map(l => {
      const id = `${l.room}-${l.dir}`, src = this.src(l, time), was = this.last[id] ?? [];
      // (a view that was not on show starts with today's light, not a dissolve from whatever hour it was last seen at)
      this.last[id] = !this.onShow.has(id) ? [src] : was.at(-1) === src ? was : [...was.filter(s => s !== src).slice(-1), src];
      return { id, xmas: this.xmas(id), pics: this.last[id], things: VIEWS[l.room][l.dir].things, coming: l !== look() };
    });
    this.onShow = new Set(all.map(f => f.id));
    return all;
  });

  constructor() {
    // While looking elsewhere the desk is not drawn (its clocks run on, so nothing falls out of step).
    effect(() => { const hide = !atDesk() && !this.coming().some(isDesk); this.desk()?.classList.toggle('looked-away', hide); wakeLayers(hide); });
    inject(DestroyRef).onDestroy(() => wakeLayers(false));
    // (The bedroom is the furthest from both: softer still than the living room. Robb.)
    // The radio stands in the office: from the living room it is music through an open door (clearest facing that door), and
    // in the music room, with a wall between, hardly there at all (Robb: even less), a little more facing the doorway. The songs of the music room the other way round.
    effect(() => {
      const l = look(), on = this.radio.playing();
      untracked(() => {
        this.radio.setDistance(l.room === 'office' ? null : l.room === 'balcony' ? { cut: l.dir === 'e' ? 900 : 700, level: l.dir === 'e' ? 0.13 : 0.1 } : l.room === 'kitchen' ? { cut: 620, level: l.dir === 'w' ? 0.12 : 0.1 } : l.room === 'bed' ? { cut: l.dir === 's' ? 700 : 520, level: l.dir === 's' ? 0.09 : 0.06 } : l.room === 'music' ? (l.dir === 'n' ? { cut: 700, level: 0.125 } : { cut: 480, level: 0.08 }) : { cut: l.dir === 's' ? 1250 : 850, level: l.dir === 's' ? 0.25 : 0.19 });
        this.music.setLevel(l.room === 'music' ? 1 : l.room === 'balcony' ? (l.dir === 'e' ? 0.32 : 0.24) : l.room === 'kitchen' ? (l.dir === 's' ? 0.36 : 0.28) : l.room === 'bed' ? (l.dir === 's' ? 0.2 : 0.14) : l.room === 'living' ? (l.dir === 's' ? 0.55 : 0.42) : 0.3);
      });
      void on;
    });
    // What is heard from outside: all of it by the open doors, most of it in the rest of that room, a little in the office.
    effect(() => { const l = look(); setOpenAir(!doorsOpen() ? 0 : l.room === 'kitchen' ? 0.45 : l.room === 'balcony' ? 1 : l.room !== 'living' ? 0.22 : l.dir === 'w' ? 1 : 0.8); });
    // A PHONE ON ITS SIDE: a swipe turns the head, as the arrows do. As no finger hovers, what can be tapped shows itself for a moment: in
    // each view the first time it is seen, and whenever something that does nothing is tapped.
    effect(stop => {
      if (!phoneWide()) return;
      const stage = this.host.parentElement!; let t: ReturnType<typeof setTimeout> | undefined;
      const show = (ms: number) => { clearTimeout(t); stage.classList.add('hints'); t = setTimeout(() => stage.classList.remove('hints'), ms); };
      this.hint = show;
      let from: { x: number; y: number; at: number; id: number } | null = null; const own = (el: Element) => el.closest('input, dialog, .time-picker, .picker-away');
      const down = (e: PointerEvent) => { from = e.isPrimary && !own(e.target as Element) ? { x: e.clientX, y: e.clientY, at: e.timeStamp, id: e.pointerId } : null; };
      const up = (e: PointerEvent) => {
        if (!from || e.pointerId !== from.id) return;
        const x = e.clientX - from.x, y = e.clientY - from.y, quick = e.timeStamp - from.at < 900; from = null;
        if (quick && Math.abs(x) > 44 && Math.abs(x) > 1.5 * Math.abs(y)) { stage.classList.remove('hints'); this.turn(x < 0 ? 1 : -1); }
      };
      const lost = () => { from = null; };                       // (the browser has taken the finger, to scroll)
      const page = stage.parentElement!, on: [string, (e: never) => void][] = [['pointerdown', down], ['pointerup', up], ['pointercancel', lost]];
      on.forEach(([n, f]) => page.addEventListener(n, f as EventListener));      // (the space beside the scene too)
      const click = (e: MouseEvent) => { if (!(e.target as Element).closest('button, a, .glass') && !own(e.target as Element)) show(2200); };
      stage.addEventListener('click', click);
      stop(() => { on.forEach(([n, f]) => page.removeEventListener(n, f as EventListener)); this.hint = null; clearTimeout(t); stage.classList.remove('hints'); stage.removeEventListener('click', click); });
    });
    effect(stop => {
      const l = look(), id = `${l.room}-${l.dir}`; if (!phoneWide() || this.busy() || !this.enabled() || hinted.has(id)) return;
      const t = setTimeout(() => { hinted.add(id); this.hint?.(2600); }, isDesk(l) ? 900 : 200); stop(() => clearTimeout(t));
    });
    // The views either side of this one, ready before they are asked for.
    let t: ReturnType<typeof setTimeout> | undefined;
    effect(() => {
      const l = look(), time = this.time(); this.dull(); if (!this.ready() || cards()) return;      // (a phone held upright has the cards, no rooms)
      clearTimeout(t);
      t = setTimeout(() => untracked(() => {
        const next = [turned(l, 1), turned(l, -1), ...VIEWS[l.room][l.dir].things.flatMap(x => x.to ? [x.to] : [])];
        for (const n of next) if (!isDesk(n)) { void this.fetch(this.src(n, time)); if (n.room !== 'office' && n.dir === 'w' && n.room !== 'music') void this.fetch(`/rooms/${n.room === 'balcony' ? 'coast' : 'out'}-${time}.webp`); }
      }), isDesk(l) ? 2500 : 200);
    });
    // A storm reaches every room: the flash comes in through the windows, and when the power dips the lights do too. The
    // strikes are the desk's own (weather.ts), and so is the thunder, which is heard everywhere at the same moment.
    const strike = (e: Event) => {
      const s = (e as CustomEvent<WorldStrike>).detail;
      this.host.querySelectorAll<HTMLElement>('.face').forEach(f => {
        const on = (sel: string, k: number) => f.querySelector(sel)?.animate(s.beats.map(([offset, o]) => ({ offset, opacity: Math.min(1, o * k) })), { duration: s.dur });
        const k = flashOn(this.time(), s.seen, s.near);
        on('.flash', k); f.querySelector('.strike')?.animate(dodgeOn(s.beats, k), { duration: s.dur });
        // (the two plants on the balcony are drawn over the room's picture: their leaves flare with it)
        const p = f.querySelector('app-plants'); if (p) { const own = getComputedStyle(p).filter, was = own === 'none' ? '' : own; p.animate(s.beats.map(([offset, o]) => ({ offset, filter: `${was} brightness(${(1 + 0.7 * o * k).toFixed(3)})` })), { duration: s.dur }); }
      });
    };
    const dip = () => {
      const k = { night: 1, evening: 0.8, afternoon: 0.3, morning: 0.3 }[this.time()];
      // (the lamps themselves go right out, whatever the hour; the room by how much of its light was theirs)
      this.host.querySelectorAll('.dark, .out, .treeless').forEach(el => el.animate([0, 0.74, 0.74, 0.2, 0.7, 0.7, 0.1, 0.4, 0.04, 0.16, 0, 0].map((o, n) => ({ opacity: !el.classList.contains('dark') ? Math.min(1, o * 1.35) : o * k, offset: [0, 0.02, 0.17, 0.2, 0.26, 0.44, 0.48, 0.57, 0.66, 0.74, 0.84, 1][n] })), { duration: 1000, delay: 70 }));
    };
    window.addEventListener('world-strike', strike); window.addEventListener('desk-power-flicker', dip);
    inject(DestroyRef).onDestroy(() => { this.music.setLevel(1); setOpenAir(0, 0.4); this.radio.setDistance(null); window.removeEventListener('world-strike', strike); window.removeEventListener('desk-power-flicker', dip); clearTimeout(t); mapOpen.set(false); });
  }

  private desk(): HTMLElement | null { return this.host.parentElement?.querySelector<HTMLElement>('.scene') ?? null; }
  protected lamps(id: string) { const l = LAMPS[id]; return l?.lit.includes(this.time()) ? l.at : []; }
  /** The sky carried on above the desk's picture (seen as a turn lifts the view), in the weather it stands in. */
  protected above = computed(() => { const w = this.weather(); return `url(/rooms/desk-above-${w === 'rain' || w === 'storm' || w === 'fog' ? w + '-' : ''}${this.time()}.webp)`; });
  /** The kitchen island's Christmas things are PART of these views' pictures while they are out (make-trees.py). */
  private trees = computed(() => seasonalShown('christmas-trees'));
  private xmas(id: string): boolean { return XMAS.has(id) && this.trees(); }
  protected lit = computed(() => ROOM[`${this.weather()}-${this.time()}`] ?? 1);
  protected dull = computed(() => this.time() === 'evening' && this.sunDown() || (this.time() === 'afternoon' || this.time() === 'evening') && (this.weather() === 'rain' || this.weather() === 'storm' || this.weather() === 'fog'));
/** The light the ROOMS stand in: under a grey sky by day, and once the sun has set, no sun falls on any wall, in ANY room (make-dull.py; Robb: they must line up). */
  protected light = computed(() => this.dull() ? `dull-${this.time()}` : this.time() as string);
  private src(l: Look, time: TimeOfDay): string { const id = `${l.room}-${l.dir}`; return `/rooms/${id}-${this.xmas(id) ? 'xmas-' : ''}${this.dull() && time === this.time() ? 'dull-' : ''}${time}.webp`; }
  private got = new Map<string, Promise<unknown>>();
  private fetch(src: string): Promise<unknown> {
    let p = this.got.get(src);
    if (!p) { const i = new Image(); i.src = src; p = i.decode().catch(() => this.got.delete(src)); this.got.set(src, p); }
    return p;
  }
  private el(l: Look): HTMLElement | null { return isDesk(l) ? this.desk() : this.host.querySelector<HTMLElement>(`[data-face="${l.room}-${l.dir}"]`); }

  /** Put the coming faces in the page, their pictures decoded, before anything moves. */
  private async prepare(...to: Look[]): Promise<void> {
    const pics = to.filter(l => !isDesk(l));
    await Promise.race([Promise.all(pics.flatMap(l => [this.fetch(this.src(l, this.time())), ...(l.room === 'music' && l.dir === 's' ? [this.fetch(`/rooms/hill-trees-${this.time()}.webp`)] : [])])), wait(3000)]);
    this.coming.set(to);
    if (to.some(isDesk)) this.desk()?.classList.remove('looked-away');       // (from room to room it stays away: it must not show behind them)
    await wait(0); await new Promise<void>(r => requestAnimationFrame(() => r()));
    // (the world outside a window takes a moment to be there: its sea and sky are drawn)
    for (let i = 0; i < 40 && [...this.host.querySelectorAll<HTMLElement>('.face.coming app-outside app-ocean-flow, .face.coming app-outside app-sky-sprites')].some(o => !o.classList.contains('on') && !(o.localName === 'app-sky-sprites' && (this.weather() === 'storm' || this.weather() === 'fog'))); i++) await wait(30);
    const shown = pics.flatMap(l => [...this.el(l)?.querySelectorAll('img:not(.flash, .treeless, .glow)') ?? []].map(i => (i as HTMLImageElement).decode().catch(() => undefined)));
    await Promise.race([Promise.all(shown), wait(1500)]);
  }
  /** The move is over. The page is brought up to date AT ONCE (the view left behind is gone, the new one stands by itself),
   *  so that the caller can take its animations off: a frame later they would let go of a view still lying there. */
  private arrive(to: Look): void {
    if (to.room === 'balcony') doorsOpen.set(true);       // (one came out through them)
    this.stepping.set(false); this.glow.set(false); look.set(to); this.coming.set([]); this.busy.set(false);
    this.said.set(`Looking at ${VIEWS[to.room][to.dir].name}`);
    this.cdr.detectChanges();
  }
  private still(): boolean { return matchMedia('(prefers-reduced-motion: reduce)').matches; }

  /** The arrows. */
  protected turn(by: 1 | -1): void { if (this.enabled()) void this.swing(by, 1); }

  /** Turn the head: one side on, or right round (two) in a single sweep past the side between. */
  private async swing(by: 1 | -1, sides: 1 | 2): Promise<void> {
    if (this.busy()) return;
    const way = [look()];
    for (let i = 0; i < sides; i++) way.push(turned(way[i], by));
    const to = way[sides], ms = sides === 1 ? TURN_MS : ROUND_MS;
    this.busy.set(true);
    this.analytics.track('room_look', { room: to.room, dir: to.dir });
    await this.prepare(...way.slice(1));
    const els = way.map(l => this.el(l));
    if (els.every(e => e) && !this.still()) {
      const d = this.host.clientWidth / 2;
      // Seen from inside, the side to the RIGHT stands at rotateY(-90): a right turn takes this one from 0 to +90 and brings
      // that one from -90 to 0. The eye is in the middle of the cube, where the pictures were taken from: only there does a
      // line (the desk's edge, the sill) run on dead straight from one side into the next.
      // (A side more than a quarter turn away is behind the visitor: not drawn, and never from its back.
      // Judge WebKit by VIDEO: its screenshots draw 3D faces that reach behind the eye wrongly, the screen does not.)
      // A corner is further off than the middle of a side (1.41 half-widths) and would look that much lower: the view moves
      // in by just that, cos + sin of the angle. In a half-turn it stays in from the first corner to the last.
      const N = 40 * sides;
      const steps = Array.from({ length: N + 1 }, (_, i) => {
        const x = i / N, t = x * x * x * (x * (6 * x - 15) + 10), a = Math.min(t, 1 - t) * sides * 90, c = Math.min(45, a) * Math.PI / 180;
        return { t, zoom: 1.01 * (Math.cos(c) + Math.sin(c)) - 0.01 * (1 - Math.min(1, a / 10)) };
      });
      const h = this.host.clientWidth * 941 / 1670, at = way.findIndex(isDesk), from = way[0];
      // (a strip that carries the desk's sky and curtain on upward goes with it, for when the eyes come up)
      const above = at < 0 ? null : this.host.querySelector<HTMLElement>('.above'), who = above ? [...way.keys(), at] : [...way.keys()];
      const all = above ? [...els, above] : els;
      this.desk()?.classList.toggle('turning', at >= 0);
      const runs = all.map((el, n) => {
        const i = who[n];
        el!.style.backfaceVisibility = 'hidden';
        el!.style.transformOrigin = `50% ${level(way[i])}%`;
        return el!.animate(steps.map(({ t, zoom }) => {
          const deg = 90 * by * (sides * t - i);
          // looking down at the desk, level again by the time it is gone (it stays down while the desk fills half the view)
          const off = at < 0 ? 1 : Math.min(1, Math.max(0, (Math.abs(90 * (sides * t - at)) - 30) / 60)), up = off * off * (3 - 2 * off);
          const eye = at < 0 ? level(to) : level(way[at]) + (level(at ? from : to) - level(way[at])) * up;
          return { opacity: Math.abs(deg) <= 95 ? 1 : 0, transform: `translateY(${(eye - level(way[i])) / 100 * h}px) scale(${zoom}) perspective(${d}px) translateZ(${d}px) rotateY(${deg}deg) translateZ(${-d}px)` };
        }), { duration: ms, fill: 'both' });
      });
      await Promise.race([Promise.all(runs.map(r => r.finished)).catch(() => undefined), wait(ms + 600)]);
      this.arrive(to);
      runs.forEach(r => r.cancel());
      this.desk()?.classList.remove('turning');
      all.forEach(el => { el!.style.transformOrigin = el!.style.backfaceVisibility = ''; });
    } else this.arrive(to);
  }

  /** Walk through a doorway: up to it, and out the other side facing the same way. */
  private async walk(t: Thing, to: Look): Promise<void> {
    if (this.busy()) return;
    const from = look();
    this.busy.set(true);
    this.analytics.track('room_enter', { room: to.room });
    await this.prepare(to);
    const a = this.el(from), b = this.el(to);
    if (a && b && !this.still()) {
      // Up to the doorway until it fills the view, and only then into the room beyond (a dissolve any earlier is two
      // rooms on top of each other). The doorway moves to the middle no faster than the picture's growing edge allows,
      // or the dark behind the picture would show.
      const [x, , w] = t.box, o = t.zoom ? 50 : x + w / 2, k = t.zoom ?? 78 / w, N = 30;
      a.style.transformOrigin = `${o}% ${level(from)}%`; b.style.zIndex = '2';
      const steps = Array.from({ length: N + 1 }, (_, i) => {
        const u = i / N, z = Math.pow(k, u * u * (3 - 2 * u)), room = (z - 1) * (o > 50 ? 100 - o : o);
        return { transform: `translateX(${Math.sign(50 - o) * Math.min(Math.abs(50 - o), room)}%) scale(${z})` };
      });
      const runs = [
        a.animate(steps, { duration: WALK_MS, fill: 'both' }),
        b.animate([{ opacity: 0 }, { opacity: 0, offset: 0.62 }, { opacity: 1 }], { duration: WALK_MS, fill: 'both' }),
      ];
      await Promise.race([Promise.all(runs.map(r => r.finished)).catch(() => undefined), wait(WALK_MS + 900)]);
      this.arrive(to);
      runs.forEach(r => r.cancel());
      a.style.transformOrigin = b.style.zIndex = '';
    } else this.arrive(to);
  }

  /** Out on the balcony: the doors slide open, and one walks up to the rail. What is far away stays where it is; the doors, the walls and the
   *  floor come toward one and pass by, and the rail ends where it is seen from there (12 ft away, then 2: OUT times as large). */
  private async stepOut(to: Look): Promise<void> {
    if (this.busy()) return;
    const from = look(), OUT = 5.4;
    this.busy.set(true);
    this.analytics.track('room_enter', { room: to.room });
    const shut = !doorsOpen(); doorsOpen.set(true);
    await Promise.race([this.fetch(`/rooms/coast-${this.time()}.webp`), wait(3000)]); this.stepping.set(true);
    await Promise.all([this.prepare(to), shut && !this.still() ? wait(1050) : null]);
    const a = this.el(from), b = this.el(to), sky = a?.querySelector<HTMLElement>('app-outside');
    if (a && b && sky && !this.still()) {
      const N = 60, at = Array.from({ length: N + 1 }, (_, i) => { const u = i / N, w = u * u * (3 - 2 * u); return 1 / (1 - w * (1 - 1 / OUT)); }), gone = at.map(s => (1 - 1 / s) / (1 - 1 / OUT));      // (at an even walk things grow by one over their distance)
      a.style.transformOrigin = sky.style.transformOrigin = `50% ${level(from)}%`; b.style.zIndex = '2';
      const t = { duration: OUT_MS, fill: 'both' as const };
      const runs = [
        a.animate(at.map(s => ({ transform: `scale(${s})` })), t), sky.animate(at.map(s => ({ transform: `scale(${1 / s})` })), t),
        // (the palms are a hundred feet off: a tenth nearer from the rail. The sky is drawn in its true height there: it settles to that on the way)
        ...[...sky.querySelectorAll<HTMLElement>('.world:has(> .palm)')].map(p => { p.style.transformOrigin = '50% 11.557cqw'; return p.animate(gone.map(w => ({ transform: `scale(${1 / (1 - w * (1 - 1 / 1.1))})` })), t); }),
        ...[...sky.querySelectorAll<HTMLElement>('.sky')].map(p => p.animate(gone.map(w => ({ transform: `scaleY(${1.46 - 0.46 * w})` })), t)),
        b.animate([{ opacity: 0 }, { opacity: 0, offset: 0.7 }, { opacity: 1, offset: 0.96 }, { opacity: 1 }], t),
      ];
      await Promise.race([Promise.all(runs.map(r => r.finished)).catch(() => undefined), wait(OUT_MS + 900)]);
      this.arrive(to);
      runs.forEach(r => r.cancel());
      a.style.transformOrigin = sky.style.transformOrigin = b.style.zIndex = '';
    } else this.arrive(to);
  }

  protected openMap(): void {
    if (this.busy()) return;
    mapOpen.set(true);
    this.analytics.track('map_open', { room: look().room });
  }

  protected mapJump(to: Look): void {
    this.analytics.track('map_jump', { room: to.room, dir: to.dir });
    void this.jump(to);
  }

  /** The novels on the desk: round to the bookcase, where a light behind them pulses for five seconds (Robb). */
  async novels(to: Look): Promise<void> {
    if (this.busy()) return;
    hinted.add(`${to.room}-${to.dir}`);      // (the light shows them: no names over the covers)
    void this.fetch('/rooms/novels-glow.webp');
    await this.jump(to);
    if (!same(look(), to)) return;
    this.glow.set(false); this.cdr.detectChanges(); this.glow.set(true);
  }
  /** The light behind the novels is on. */
  protected glow = signal(false);

  /** From the map, or the books on the desk: a view of the same room is turned to; another room dissolves in. */
  async jump(to: Look): Promise<void> {
    const from = look();
    if (this.busy() || same(from, to)) return;
    for (const by of [1, -1] as const) if (same(turned(from, by), to)) return this.swing(by, 1);
    if (from.room === to.room) return this.swing(1, 2);
    this.busy.set(true);
    await this.prepare(to);
    const a = this.el(from), b = this.el(to);
    if (a && b && !this.still()) {
      // the desk lies under the other views: going to it, the view on top fades away; else the new one fades in on top
      const top = isDesk(to) ? a : b;
      top.style.zIndex = '2';
      const run = top.animate([{ opacity: 0 }, { opacity: 1 }], { duration: JUMP_MS, easing: 'ease-in-out', direction: isDesk(to) ? 'reverse' : 'normal', fill: 'both' });
      await Promise.race([run.finished.catch(() => undefined), wait(JUMP_MS + 600)]);
      this.arrive(to);
      run.cancel(); top.style.zIndex = '';
    } else this.arrive(to);
  }

  protected use(t: Thing, ev?: MouseEvent): void {
    this.analytics.track('room_click', { thing: t.key });
    if (t.spin) { if (!ev?.detail) this.globe()?.push(); }      // (a hand on it: globe.ts; here the keyboard)
    else if (t.to && isDesk(t.to)) void this.jump(t.to);        // (the desk is no side of a cube to walk up to)
    else if (t.to && t.out) void this.stepOut(t.to);
    else if (t.to) void this.walk(t, t.to);
    else if (t.doors) { doorsOpen.update(v => !v); this.said.set(doorsOpen() ? 'The doors are open' : 'The doors are closed'); }
    else if (t.song !== undefined) this.music.play(t.song);
    else if (t.deck) { if (this.music.song()) this.music.toggle(); else this.music.play(0); }
    else if (t.route) this.go.emit(t.route);
    else if (t.href) window.open(t.href, '_blank', 'noopener');
    else {
      this.said.set(`${t.label}: closed`);
      if (!this.still()) this.host.querySelector(`[data-thing="${t.key}"] span`)?.animate(
        [{ translate: '0' }, { translate: '-4px' }, { translate: '4px' }, { translate: '-2px' }, { translate: '0' }], { duration: 320 });
    }
  }

  /** A tap on any window's glass knocks, as on the desk's (Robb). */
  onTap(ev: MouseEvent): void {
    const el = ev.target as Element; if (!isTap(ev) || this.busy() || this.atDesk() || el.closest('button, dialog, input')) return;
    const face = Array.from(this.host.querySelectorAll<HTMLElement>('.face:not(.coming)')).at(-1); if (!face) return;
    const r = face.getBoundingClientRect(); if (onGlass(face.dataset['face']!, (ev.clientX - r.left) / r.width * 100, (ev.clientY - r.top) / r.height * 100, doorsOpen())) knock();
  }

  protected onKey(ev: KeyboardEvent): void {
    if (ev.key !== 'ArrowLeft' && ev.key !== 'ArrowRight') return;
    if (ev.ctrlKey || ev.metaKey || ev.altKey || ev.shiftKey || ev.defaultPrevented || !this.enabled() || mapOpen()) return;
    if ((ev.target as HTMLElement | null)?.closest?.('input, textarea, select, [contenteditable]')) return;
    if (!this.host.getClientRects().length) return;            // mobile card layout
    ev.preventDefault();
    this.turn(ev.key === 'ArrowLeft' ? -1 : 1);
  }
}
