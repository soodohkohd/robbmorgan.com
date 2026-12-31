import { ApplicationRef, EnvironmentInjector, Injectable, computed, createComponent, effect, inject, signal, untracked } from '@angular/core';
import { AmbientAudioService } from '../../ambient-audio.service';
import { Analytics } from '../../analytics.service';
import { onUpright } from '../screen';
import { TRACKS } from '../../sections/music/tracks';

/** THE MUSIC ROOM'S OWN MUSIC (Robb): one of the songs on its wall, chosen by its cover, with a small player at the bottom of
 *  the screen; closing that stops it. It belongs to the SITE, not to the room: the song and its player go along to every view
 *  and every page until the song is over or the player is closed (Robb). The office's radio stops while a song plays and goes on
 *  by itself when it does not. */
@Injectable({ providedIn: 'root' })
export class RoomMusic {
  private readonly radio = inject(AmbientAudioService);
  private readonly analytics = inject(Analytics);
  private readonly app = inject(ApplicationRef);
  private readonly env = inject(EnvironmentInjector);
  private shown = false;
  private readonly index = signal<number | null>(null);
  /** The song in the player; null: the player is closed. */
  readonly song = computed(() => { const i = this.index(); return i === null ? null : TRACKS[i]; });
  readonly playing = signal(false);
  readonly time = signal(0);
  readonly length = signal(0);
  readonly failed = signal(false);
  private audio?: HTMLAudioElement;
  private level = 1;
  /** The whole file, fetched while it already plays: the site's server cannot serve a song from the middle (no Range
   *  requests), so a jump along the track is made in this copy. */
  private whole: { src: string; url: string } | null = null;
  private jump: number | null = null;

  constructor() {
    onUpright(up => { if (up) this.close(); });
    // (the radio turned on by hand while a song plays: the song makes way)
    effect(() => { if (this.radio.playing()) untracked(() => { if (this.playing()) this.audio?.pause(); }); });
  }

  play(i: number): void {
    const t = TRACKS[i]; if (!t) return;
    if (this.index() === i && !this.failed()) { if (!this.playing()) this.toggle(); return; }
    const a = this.ensure();
    this.drop(); this.index.set(i); this.time.set(0); this.length.set(0); this.failed.set(false);
    a.src = t.src; a.volume = this.level;
    this.start(a); this.show();
    this.analytics.track('music_play', { title: t.title, via: 'room' });
    void fetch(t.src).then(r => { if (!r.ok) throw r; return r.blob(); }).then(b => {
      if (this.song() !== t) return;
      this.whole = { src: t.src, url: URL.createObjectURL(b) };
      if (this.jump !== null) this.seek(this.jump);
    }).catch(() => undefined);
  }
  /** The player, put on the page itself the first time it is needed (nothing of it is loaded before). */
  private show(): void {
    if (this.shown) return;
    this.shown = true;
    void import('./song-player').then(({ SongPlayer }) => {
      const c = createComponent(SongPlayer, { environmentInjector: this.env });
      document.body.append(c.location.nativeElement); this.app.attachView(c.hostView);
    }).catch(() => { this.shown = false; });
  }
  /** Something else wants to be heard (the Music page's own players). */
  pause(): void { if (this.playing()) this.audio?.pause(); }
  toggle(): void {
    const a = this.audio; if (!a || !this.song()) return;
    if (this.playing()) a.pause();
    else { if (a.ended) { a.currentTime = 0; this.time.set(0); } this.start(a); }
  }
  seek(s: number): void {
    const a = this.audio; if (!a || !this.song()) return;
    this.time.set(s);
    if (!this.whole) { this.jump = s; return; }
    this.jump = null;
    if (a.src !== this.whole.url) {
      const on = this.playing();
      a.src = this.whole.url; a.currentTime = s;
      if (on) void a.play().catch(() => this.stopped());
    } else a.currentTime = s;
  }
  /** Closing the player stops the music. */
  close(): void {
    if (this.index() === null) return;
    this.index.set(null);
    this.audio?.pause(); this.audio?.removeAttribute('src'); this.audio?.load();
    this.drop(); this.stopped();
  }
  /** How loud it is from where the visitor stands. */
  setLevel(k: number): void {
    this.level = k; const a = this.audio; if (!a) return;
    const from = a.volume, t0 = performance.now(), step = () => { const x = Math.min(1, (performance.now() - t0) / 700); if (this.level !== k) return; a.volume = from + (k - from) * x; if (x < 1) setTimeout(step, 30); };
    step();
  }

  private start(a: HTMLAudioElement): void {
    this.playing.set(true); this.radio.suspend('song');
    a.play().catch(e => { if ((e as DOMException)?.name !== 'AbortError') this.stopped(); });
  }
  private stopped(): void { this.playing.set(false); this.radio.resume('song'); }
  private drop(): void { if (this.whole) URL.revokeObjectURL(this.whole.url); this.whole = null; this.jump = null; }
  private ensure(): HTMLAudioElement {
    if (this.audio) return this.audio;
    const a = this.audio = new Audio(); a.preload = 'auto';
    a.addEventListener('timeupdate', () => { if (this.jump === null && !a.seeking) this.time.set(a.currentTime); });
    a.addEventListener('durationchange', () => { if (Number.isFinite(a.duration)) this.length.set(a.duration); });
    a.addEventListener('playing', () => { if (this.song()) { this.playing.set(true); this.radio.suspend('song'); } });
    // (a new source stops the old one first: not a stop)
    a.addEventListener('pause', () => setTimeout(() => { if (a.paused && this.song()) this.stopped(); }, 120));
    a.addEventListener('ended', () => {
      this.time.set(this.length()); this.stopped();
      const over = this.song(); setTimeout(() => { if (this.song() === over && a.ended) this.close(); }, 1200);      // (the music is over: the player goes)
    });
    a.addEventListener('error', () => { if (this.song()) { this.failed.set(true); this.stopped(); } });
    return a;
  }
}
