import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RoomMusic } from './room-music';

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** The song on in the music room: at the bottom of the screen, dressed as the Scene panel (styles.scss .time-picker). It lies
 *  over the whole site (room-music.ts puts it on the page) and goes along everywhere; its close button takes it away, and the
 *  music with it. With the Scene panel open it stands above that (styles.scss "SONG PLAYER"). */
@Component({
  selector: 'app-song-player',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (m.song(); as s) {
      <section class="player" role="group" [attr.aria-label]="'Now playing: ' + s.title" (click)="$event.stopPropagation()" (keydown)="key($event)">
        <img [src]="s.cover" alt="" />
        <button type="button" class="play" [attr.aria-label]="m.playing() ? 'Pause' : 'Play'" (click)="m.toggle()">
          <svg viewBox="0 0 24 24" aria-hidden="true">@if (m.playing()) { <path d="M7 5h3.6v14H7zM13.4 5H17v14h-3.6z" /> } @else { <path d="M8 4.8v14.4L19.5 12z" /> }</svg>
        </button>
        <div class="mid">
          <p><b>{{ s.title }}</b><span>{{ m.failed() ? 'This song could not be loaded' : s.style }}</span></p>
          <div class="line">
            <output>{{ now() }}</output>
            <input type="range" min="0" step="1" [max]="m.length() || 1" [value]="m.time()" [disabled]="!m.length()" [style.--at]="at()" aria-label="Position in the song" [attr.aria-valuetext]="now() + ' of ' + full()"
              (input)="m.seek(+$any($event.target).value)" (pointerup)="$any($event.target).blur()" />
            <output>{{ full() }}</output>
          </div>
        </div>
        <button type="button" class="x" aria-label="Stop the music and close" (click)="m.close()">×</button>
      </section>
    }
  `,
  styles: `
    .player {
      position: fixed; left: 50%; bottom: var(--player-up, 4.5vh); z-index: 230; box-sizing: border-box; transition: bottom 260ms ease; display: flex; align-items: center; gap: 0.85rem; width: min(35rem, calc(100% - 17rem)); padding: 0.7rem 0.8rem;
      background: linear-gradient(180deg, rgba(58, 38, 27, 0.72), rgba(30, 19, 13, 0.8)); border: 1px solid rgba(176, 136, 80, 0.5); border-radius: 12px;
      box-shadow: 0 18px 40px rgba(0, 0, 0, 0.5), 0 2px 6px rgba(0, 0, 0, 0.35), inset 0 1px 0 rgba(244, 234, 213, 0.1);
      backdrop-filter: blur(3px) saturate(1.1); -webkit-backdrop-filter: blur(3px) saturate(1.1);
      transform: translateX(-50%); animation: up 320ms cubic-bezier(0.2, 0.7, 0.2, 1) both; color: var(--parchment); pointer-events: auto;
    }
    @keyframes up { from { opacity: 0; transform: translate(-50%, 12px); } to { opacity: 1; transform: translate(-50%, 0); } }
    img { width: 3.3rem; height: 3.3rem; flex: none; object-fit: cover; border-radius: 6px; box-shadow: 0 2px 8px rgba(0, 0, 0, 0.5); }
    button { border: 0; cursor: pointer; border-radius: 50%; flex: none; display: grid; place-items: center; }
    .play { width: 2.75rem; height: 2.75rem; background: linear-gradient(180deg, #c79c60, var(--brass)); color: var(--walnut-deep); box-shadow: 0 2px 8px rgba(0, 0, 0, 0.45); }
    .play svg { width: 1.5rem; height: 1.5rem; fill: currentColor; }
    .play:hover { filter: brightness(1.1); }
    .x { align-self: flex-start; width: 1.75rem; height: 1.75rem; background: none; color: var(--brass-soft); font: 1.25rem / 1 var(--sans); }
    .x:hover { color: var(--parchment); background: rgba(244, 234, 213, 0.1); }
    button:focus-visible, input:focus-visible { outline: 2px solid #f2c978; outline-offset: 2px; }
    .mid { flex: 1; min-width: 0; }
    p { margin: 0 0 0.1rem; display: flex; align-items: baseline; gap: 0.7rem; white-space: nowrap; overflow: hidden; }
    b { font: 400 1.08rem / 1.3 var(--serif); letter-spacing: 0.02em; color: #f4ead5; }
    p span { font: 500 0.74rem / 1.3 var(--sans); color: rgba(248, 239, 216, 0.7); overflow: hidden; text-overflow: ellipsis; }
    .line { display: flex; align-items: center; gap: 0.6rem; }
    output { font: 500 0.76rem / 1 var(--sans); font-variant-numeric: tabular-nums; color: rgba(248, 239, 216, 0.85); min-width: 2.2rem; }
    output:last-child { text-align: right; }
    input { -webkit-appearance: none; appearance: none; flex: 1; min-width: 0; height: 1.4rem; margin: 0; background: none; cursor: pointer; border-radius: 6px; }
    input::-webkit-slider-runnable-track { height: 0.35rem; border-radius: 9px; background: linear-gradient(to right, #c79c60 var(--at), rgba(244, 234, 213, 0.2) var(--at)); }
    input::-moz-range-track { height: 0.35rem; border-radius: 9px; background: linear-gradient(to right, #c79c60 var(--at), rgba(244, 234, 213, 0.2) var(--at)); }
    input::-webkit-slider-thumb { -webkit-appearance: none; appearance: none; width: 0.95rem; height: 0.95rem; margin-top: -0.3rem; border-radius: 50%; border: 0; background: #f0d9ad; box-shadow: 0 1px 5px rgba(0, 0, 0, 0.5); }
    input::-moz-range-thumb { width: 0.95rem; height: 0.95rem; border-radius: 50%; border: 0; background: #f0d9ad; box-shadow: 0 1px 5px rgba(0, 0, 0, 0.5); }
    @media (max-width: 759px) { .player { width: calc(100% - 1.5rem); bottom: 0.75rem; } }
    @media (prefers-reduced-motion: reduce) { .player { animation: none; } }
  `,
})
export class SongPlayer {
  protected readonly m = inject(RoomMusic);
  /** Space and Enter press its buttons; the page behind (the desk's terminal opens on any key) must not hear them. */
  protected key(ev: KeyboardEvent): void { if (ev.key.length === 1 || ev.key === 'Enter') ev.stopPropagation(); }
  protected readonly now = computed(() => clock(this.m.time()));
  protected readonly full = computed(() => (this.m.length() ? clock(this.m.length()) : '-:--'));
  protected readonly at = computed(() => `${this.m.length() ? Math.min(100, this.m.time() / this.m.length() * 100) : 0}%`);
}
