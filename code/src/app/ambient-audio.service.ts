import { onUpright, silent } from './landing/screen';
import { effect, Injectable, signal } from '@angular/core';
import { seasonalShown } from './seasonal';

const JSB_TRACKS: readonly string[] = [
  '/audio/JSB1.mp3',
  '/audio/JSB2.mp3',
  '/audio/JSB3.mp3',
  '/audio/JSB4.mp3',
  '/audio/JSB5.mp3',
  '/audio/JSB6.mp3',
  '/audio/JSB7.mp3',
  '/audio/JSB8.mp3',
  '/audio/JSB9.mp3',
];

/** Seasonal radio playlist (tag `christmas-music`). Files live in
 *  public/audio/christmas/; originals + provenance in artifacts/christmas/
 *  (US military band recordings, public domain as US government works). */
const CHRISTMAS_TRACKS: readonly string[] = [
  '/audio/christmas/hark-the-herald-angels-sing.mp3',
  '/audio/christmas/o-christmas-tree.mp3',
  '/audio/christmas/we-three-kings.mp3',
  '/audio/christmas/carol-of-the-bells.mp3',
  '/audio/christmas/carol-of-the-bells-ukrainian.mp3',
  '/audio/christmas/o-holy-night.mp3',
  '/audio/christmas/waltz-of-the-flowers.mp3',
];

/** July 4th playlist (tag `july-4-music`). Files in public/audio/july-4/;
 *  originals + provenance in artifacts/july-4/ (US military bands, public
 *  domain; Sousa marches and traditional patriotic songs). */
const JULY4_TRACKS: readonly string[] = [
  '/audio/july-4/stars-and-stripes-forever.mp3',
  '/audio/july-4/washington-post.mp3',
  '/audio/july-4/liberty-bell.mp3',
  '/audio/july-4/semper-fidelis.mp3',
  '/audio/july-4/battle-hymn-of-the-republic.mp3',
  '/audio/july-4/yankee-doodle.mp3',
  '/audio/july-4/america-the-beautiful.mp3',
];

/** New Year's playlist (tag `new-year-music`): Strauss and "Auld Lang Syne",
 *  US Marine Band (public domain). Provenance in artifacts/new-year/. */
const NEW_YEAR_TRACKS: readonly string[] = [
  '/audio/new-year/blue-danube.mp3',
  '/audio/new-year/radetzky-march.mp3',
  '/audio/new-year/auld-lang-syne.mp3',
];

/** St. Patrick's playlist (tag `st-patricks-music`): Irish tunes by US
 *  military bands (public domain). Provenance in artifacts/st-patricks/. */
const ST_PATRICKS_TRACKS: readonly string[] = [
  '/audio/st-patricks/irish-rover.mp3',
  '/audio/st-patricks/wearing-of-the-green.mp3',
  '/audio/st-patricks/believe-me.mp3',
  '/audio/st-patricks/minstrel-boy.mp3',
  '/audio/st-patricks/garryowen.mp3',
];

/** Halloween playlist (tag `halloween-music`): original tracks Robb made
 *  in Suno; sources in "artifacts/halloween music/". */
const HALLOWEEN_TRACKS: readonly string[] = [
  '/audio/halloween/poltergeist-groove.mp3',
  '/audio/halloween/stalkers-in-the-snow.mp3',
  '/audio/halloween/stalking-shadows.mp3',
  '/audio/halloween/the-jolly-phantoms-waltz.mp3',
  '/audio/halloween/the-lurching-waltz.mp3',
  '/audio/halloween/the-stalkers-theme.mp3',
  '/audio/halloween/the-stalkers-return-2.mp3',
  '/audio/halloween/the-stalkers-return.mp3',
  '/audio/halloween/uneven-ostinato-2.mp3',
  '/audio/halloween/uneven-ostinato.mp3',
];

/** Thanksgiving playlist (tag `thanksgiving-music`): harvest / Americana by
 *  the US Air Force Band (public domain); provenance in artifacts/thanksgiving/. */
const THANKSGIVING_TRACKS: readonly string[] = [
  '/audio/thanksgiving/over-the-river.mp3',
  '/audio/thanksgiving/simple-gifts.mp3',
  '/audio/thanksgiving/shenandoah.mp3',
  '/audio/thanksgiving/turkey-in-the-straw.mp3',
  '/audio/thanksgiving/goin-home.mp3',
  '/audio/thanksgiving/amazing-grace.mp3',
];

type Playlist = 'jsb' | 'christmas' | 'july-4' | 'new-year' | 'st-patricks' | 'halloween' | 'thanksgiving';
const PLAYLISTS: Record<Playlist, readonly string[]> = {
  jsb: JSB_TRACKS, christmas: CHRISTMAS_TRACKS, 'july-4': JULY4_TRACKS, 'new-year': NEW_YEAR_TRACKS,
  'st-patricks': ST_PATRICKS_TRACKS, halloween: HALLOWEEN_TRACKS, thanksgiving: THANKSGIVING_TRACKS,
};

/**
 * Singleton ambient-music player. Outlives route navigation (it's
 * `providedIn: 'root'`) so toggling sound ON on the landing page
 * keeps playing as the user clicks into sub-pages and back.
 *
 * On the first construction of the session (i.e. when the user enters
 * the site) a random shuffled order of the tracks is generated and
 * persisted to sessionStorage — whether or not the user ever turns the
 * music ON. That fixed shuffled order is the playback order for the
 * entire session: tracks play through it in sequence and loop forever.
 * A refresh reuses the same stored order, so the playlist is stable for
 * the whole session. (suspend()/resume() for the Music page resumes the
 * same track where it was paused — it doesn't disturb the playlist.)
 *
 * Playing state is mirrored to sessionStorage so a tab refresh tries to
 * resume the previous state. On a fresh session (no entry), the
 * default is OFF — browsers block autoplay without a prior user
 * gesture, so we don't attempt to play until the user clicks the
 * sound hotspot at least once.
 */
@Injectable({ providedIn: 'root' })
export class AmbientAudioService {
  private readonly storageKey = 'rm-ambient-audio-playing';
  /** Seasonal playlist swap — see seasonal.ts tags `christmas-music` and
   *  `july-4-music`. Follows the date AND the scene picker's Season row
   *  (reactive: picking None switches the radio to JSB right away). */
  private playlist: Playlist = 'jsb';
  /** Separate order key per playlist so a stored shuffle of one is never
   *  mistaken for another across a season edge. */
  private orderKey = 'rm-ambient-audio-order';
  private tracks: readonly string[] = JSB_TRACKS;

  private usePlaylist(p: Playlist): void {
    this.playlist = p;
    this.orderKey = p === 'jsb' ? 'rm-ambient-audio-order' : `rm-ambient-audio-order-${p}`;
    this.tracks = PLAYLISTS[p];
  }

  /** The season changed (scene picker): swap playlists, and if the radio is
   *  on, start the other playlist's current track right away. */
  private switchPlaylist(p: Playlist): void {
    if (p === this.playlist) return;
    this.usePlaylist(p);
    this.order = this.loadOrCreateOrder();
    this.playlistPos = 0;
    const audio = this.audio;
    if (!audio) return;
    if (this.currentBlobUrl) {
      URL.revokeObjectURL(this.currentBlobUrl);
      if (this.currentBlobTrack) this.prefetched.delete(this.currentBlobTrack);
      this.currentBlobUrl = this.currentBlobTrack = undefined;
    }
    const wasOn = this.playing() && !this.suspended;
    this.selfPaused = true;
    audio.src = this.currentTrack();
    if (wasOn) this.playCurrent(1);
  }

  /** Shuffled play order for this session — indices into `tracks`.
   *  Built once per session (persisted to sessionStorage). */
  private order: number[] = [];
  /** Pointer into `order` — which slot of the shuffled playlist is current. */
  private playlistPos = 0;

  private audio?: HTMLAudioElement;

  /** Set while a component (e.g. the Music page) has explicitly
   *  paused the ambient track for the duration of its view.
   *  Suspend doesn't touch sessionStorage so user intent survives. */
  private suspended = false;
  /** Who keeps it quiet: the Music page, a song from the music room (rooms/room-music.ts). It goes on when none does. */
  private readonly holds = new Set<string>();
  private wasPlayingBeforeSuspend = false;

  /** A phone turned upright: off, and it stays off (landing/screen.ts). */
  private readonly uprightOff = onUpright(up => {
    if (!up) return;
    this.wasPlayingBeforeSuspend = false;
    this.pauseSelf(); this.setState(false);
  });

  readonly playing = signal(false);

  constructor() {
    const want = (): Playlist =>
      seasonalShown('new-year-music') && NEW_YEAR_TRACKS.length ? 'new-year'
      : seasonalShown('christmas-music') && CHRISTMAS_TRACKS.length ? 'christmas'
      : seasonalShown('july-4-music') && JULY4_TRACKS.length ? 'july-4'
      : seasonalShown('st-patricks-music') && ST_PATRICKS_TRACKS.length ? 'st-patricks'
      : seasonalShown('halloween-music') && HALLOWEEN_TRACKS.length ? 'halloween'
      : seasonalShown('thanksgiving-music') && THANKSGIVING_TRACKS.length ? 'thanksgiving'
      : 'jsb';
    this.usePlaylist(want());
    if (typeof window === 'undefined') return;
    effect(() => {
      const c = want();
      queueMicrotask(() => this.switchPlaylist(c));
    });
    // Establish the session's shuffled playlist on site entry, regardless
    // of whether the music is ever turned ON.
    this.order = this.loadOrCreateOrder();
    const stored = sessionStorage.getItem(this.storageKey);
    if (stored === 'true') {
      // Try to resume the previously-on state after a refresh.
      this.tryStart();
    }
  }

  /** Read the session's shuffled order from sessionStorage, or build a
   *  fresh Fisher-Yates shuffle and persist it. Validates that a stored
   *  value is a permutation of all track indices (guards against a stale
   *  entry from an older build with a different track count). */
  private loadOrCreateOrder(): number[] {
    const stored = sessionStorage.getItem(this.orderKey);
    if (stored) {
      try {
        const parsed = JSON.parse(stored) as number[];
        const valid = Array.isArray(parsed)
          && parsed.length === this.tracks.length
          && parsed.every(n => Number.isInteger(n) && n >= 0 && n < this.tracks.length)
          && new Set(parsed).size === this.tracks.length;
        if (valid) return parsed;
      } catch {
        // fall through and rebuild
      }
    }
    const order = this.tracks.map((_, i) => i);
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    sessionStorage.setItem(this.orderKey, JSON.stringify(order));
    return order;
  }

  /** Resolve the current playlist slot to a track URL. */
  private currentTrack(): string {
    return this.tracks[this.order[this.playlistPos]];
  }

  /** The power dips in a storm (the monitor, the radio's dial and the room light flicker: landing.ts): the radio cuts
   *  out and in with them. Muting, not volume: iOS ignores an audio element's volume. Nothing if it is not playing. */
  powerDip(): void {
    const audio = this.audio;
    if (!audio || !this.playing() || audio.muted) return;
    const cut: [number, boolean][] = [[90, true], [270, false], [330, true], [550, false]];   // ms, muted: as the screen goes
    for (const [t, m] of cut) setTimeout(() => { if (this.audio === audio) audio.muted = m; }, t);
  }

  /* ---------- the radio from another room (Robb: "softer / muffled if I'm not in the office") ----------
     The music goes through a low-pass and a gain, as walls and an open door take the top end and the level off. The graph is
     made the first time the visitor leaves the office with the radio on (a click or a key, so sound is allowed), and only
     once its context is RUNNING: from then on the element is heard through it alone, and a suspended one would be silence. */
  private walls?: { ctx: AudioContext; lp: BiquadFilterNode; g: GainNode };
  private far: { cut: number; level: number } | null = null;
  /** null: in the room with it; else how much of it comes through. */
  setDistance(far: { cut: number; level: number } | null): void {
    this.far = far;
    if (far) this.wall();
    if (this.walls) {
      const { ctx, lp, g } = this.walls, t = ctx.currentTime;
      lp.frequency.setTargetAtTime(far?.cut ?? 20_000, t, 0.22); g.gain.setTargetAtTime(far?.level ?? 1, t, 0.22);
    }
  }
  private wall(): void {
    const audio = this.audio;
    if (this.walls || !audio || !this.playing() || typeof AudioContext === 'undefined') return;
    const ctx = new AudioContext();
    void ctx.resume().catch(() => undefined).then(() => {
      if (ctx.state !== 'running' || this.walls || this.audio !== audio) { void ctx.close(); return; }
      const lp = ctx.createBiquadFilter(), g = ctx.createGain(); lp.type = 'lowpass'; lp.frequency.value = 20_000; lp.Q.value = 0.4;
      ctx.createMediaElementSource(audio).connect(lp).connect(g).connect(ctx.destination);
      this.walls = { ctx, lp, g };
      ctx.addEventListener('statechange', () => { if (ctx.state !== 'running' && this.playing()) void ctx.resume().catch(() => undefined); });
      this.setDistance(this.far);
    });
  }

  toggle(): void {
    if (this.walls?.ctx.state === 'suspended') void this.walls.ctx.resume();
    this.ensure();
    if (!this.audio) return;
    if (this.playing()) {
      this.pauseSelf();
      this.setState(false);
    } else {
      this.selfPaused = false;
      this.audio.play()
        .then(() => this.setState(true))
        .catch(e => this.onStartFailed(e));
    }
  }

  /** play() was refused when the user turned the radio on. A blocked
   *  autoplay (NotAllowedError) means stay OFF; anything else is a bad
   *  track, so keep the user's intent ON and move on to the next one. */
  private onStartFailed(e: unknown): void {
    if ((e as DOMException)?.name === 'NotAllowedError') {
      this.setState(false);
      return;
    }
    this.setState(true);
    this.onTrackFailed();
  }

  private tryStart(): void {
    this.ensure();
    this.audio?.play()
      .then(() => this.setState(true))
      .catch(e => this.onStartFailed(e));
  }

  /** Best-effort autoplay used at first landing-page mount. Marks
   *  intent as ON so the toggle UI reflects it, then attempts to
   *  play immediately. If the browser blocks autoplay (no recent
   *  user gesture), wires one-time listeners for the next user
   *  interaction and plays then. */
  autoStart(): void {
    if (typeof window === 'undefined' || this.playing() || silent()) return;
    this.ensure();
    if (!this.audio) return;

    // Mark intent ON in sessionStorage even before play() resolves,
    // so a refresh during the wait still tries to resume.
    sessionStorage.setItem(this.storageKey, 'true');

    this.audio.play()
      .then(() => this.setState(true))
      .catch(() => {
        // Autoplay blocked — wait for first user interaction.
        const startOnInteraction = () => {
          ['click', 'keydown', 'touchstart', 'pointerdown'].forEach(t =>
            document.removeEventListener(t, startOnInteraction, true));
          if (this.audio && !this.playing() && !silent()) {
            this.audio.play()
              .then(() => this.setState(true))
              .catch(() => this.setState(false));
          }
        };
        ['click', 'keydown', 'touchstart', 'pointerdown'].forEach(t =>
          document.addEventListener(t, startOnInteraction, { once: true, capture: true }));
      });
  }

  /* ---------- Resilient playback ----------
     The site's static server (pm2 serve) ignores HTTP Range requests.
     Browsers buffer long tracks in pieces and resume with a Range request,
     which this server answers with the whole file from byte 0 — the
     browser treats that as a network error and the element goes silent
     (no 'ended', so the playlist used to stop for good, ~an hour in).
     So: every track after the first is downloaded WHOLE in the background
     (fetch -> blob: URL) while the previous one plays, and plays from
     memory. The first track streams from its URL as before, because
     play() must be called promptly inside the click gesture. On top of
     that, errors and long stalls skip to the next track, and pauses from
     outside the page (media keys, headphones unplugged, OS audio focus)
     are reflected in the ON/OFF state instead of leaving it stale. */

  /** Track URL -> promise of a blob: URL for the fully downloaded file. */
  private readonly prefetched = new Map<string, Promise<string>>();
  /** blob: URL currently loaded in the element (revoked when replaced),
   *  and the track it belongs to, so its cache entry is dropped with it. */
  private currentBlobUrl?: string;
  private currentBlobTrack?: string;
  /** Consecutive failed tracks; stops the radio if every track fails. */
  private failures = 0;
  /** True from our own pause() until we next start playing, so the
   *  (asynchronous) 'pause' event can tell an external pause — headphones
   *  unplugged, a media key, OS audio focus — from our own. */
  private selfPaused = false;
  private lastProgress = { time: -1, at: 0 };
  private watchdog?: number;

  private prefetch(url: string): Promise<string> {
    let p = this.prefetched.get(url);
    if (!p) {
      p = fetch(url)
        .then(r => {
          if (!r.ok) throw new Error(`${r.status} ${url}`);
          return r.blob();
        })
        .then(b => URL.createObjectURL(b));
      // A failed prefetch must not stick: drop it so a later pass retries.
      p.catch(() => this.prefetched.delete(url));
      this.prefetched.set(url, p);
    }
    return p;
  }

  private nextTrackUrl(): string {
    return this.tracks[this.order[(this.playlistPos + 1) % this.order.length]];
  }

  /** Move to the next playlist slot and start it (from memory if the
   *  prefetch finished, else from the network). */
  private advance(): void {
    const audio = this.audio;
    if (!audio) return;
    this.playlistPos = (this.playlistPos + 1) % this.order.length;
    const url = this.currentTrack();
    const start = (src: string, blob: boolean) => {
      // Free the finished track's memory AND forget its cache entry in the
      // same step, so a later loop re-downloads it instead of handing the
      // element a revoked blob: URL (which errors and skips a good track).
      if (this.currentBlobUrl && this.currentBlobUrl !== src) {
        URL.revokeObjectURL(this.currentBlobUrl);
        if (this.currentBlobTrack) this.prefetched.delete(this.currentBlobTrack);
      }
      this.currentBlobUrl = blob ? src : undefined;
      this.currentBlobTrack = blob ? url : undefined;
      audio.src = src;
      this.playCurrent(1);
    };
    const pending = this.prefetched.get(url);
    if (pending) pending.then(u => start(u, true), () => start(url, false));
    else start(url, false);
  }

  /** play() with one retry — an auto-advance can be refused transiently
   *  (e.g. while the OS hands audio focus back). */
  private playCurrent(retries: number): void {
    this.selfPaused = false;
    this.audio?.play()
      .then(() => {
        this.failures = 0;
        this.setState(true);
        this.prefetch(this.nextTrackUrl()).catch(() => undefined);
      })
      .catch(() => {
        if (retries > 0) window.setTimeout(() => this.playCurrent(retries - 1), 1500);
        else this.setState(false);
      });
  }

  /** A track failed to load/decode or stalled: skip it. Give up (radio
   *  OFF) only if every track in the playlist failed in a row. */
  private onTrackFailed(): void {
    if (!this.playing() || this.suspended) return;
    if (++this.failures >= this.order.length) {
      this.failures = 0;
      this.setState(false);
      return;
    }
    this.advance();
  }

  private ensure(): void {
    if (this.audio || typeof window === 'undefined') return;
    const audio = new Audio(this.currentTrack());
    audio.preload = 'auto';
    // Advance through the session's shuffled playlist, looping forever.
    audio.addEventListener('ended', () => this.advance());
    audio.addEventListener('error', () => this.onTrackFailed());
    audio.addEventListener('playing', () => {
      // Once the current track is going, fetch the next one whole.
      this.prefetch(this.nextTrackUrl()).catch(() => undefined);
    });
    audio.addEventListener('pause', () => {
      // Paused by something outside the page: show the radio as OFF so a
      // click restarts it, rather than claiming to play in silence. Checked
      // a beat later so a track change (src swap -> play) isn't mistaken
      // for one.
      window.setTimeout(() => {
        if (audio.paused && !audio.ended && !this.selfPaused && !this.suspended && this.playing()) {
          this.setState(false);
        }
      }, 600);
    });
    // Stall watchdog: playing, not paused, but the clock hasn't moved
    // for 20 s (a stuck network stream) -> skip to the next track.
    this.watchdog = window.setInterval(() => {
      if (!this.playing() || audio.paused || audio.ended) {
        this.lastProgress = { time: -1, at: Date.now() };
        return;
      }
      if (audio.currentTime !== this.lastProgress.time) {
        this.lastProgress = { time: audio.currentTime, at: Date.now() };
      } else if (Date.now() - this.lastProgress.at > 20_000) {
        this.lastProgress = { time: -1, at: Date.now() };
        this.onTrackFailed();
      }
    }, 5_000);
    this.audio = audio;
  }

  /** Pause the element without the 'pause' listener treating it as an
   *  external pause. */
  private pauseSelf(): void {
    this.selfPaused = true;
    this.audio?.pause();
  }

  private setState(playing: boolean): void {
    this.playing.set(playing);
    if (typeof window !== 'undefined') {
      sessionStorage.setItem(this.storageKey, String(playing));
    }
  }

  /** Pause the ambient track without changing the user-intent
   *  (sessionStorage). Use when a sub-page needs the speakers
   *  for its own audio — e.g. the Music page. resume() picks
   *  it back up where it left off. */
  suspend(by = 'page'): void {
    this.holds.add(by);
    if (this.suspended) return;
    this.suspended = true;
    this.wasPlayingBeforeSuspend = this.playing();
    if (this.audio && this.playing()) {
      this.pauseSelf();
      this.playing.set(false);
    }
  }

  resume(by = 'page'): void {
    this.holds.delete(by);
    if (!this.suspended || this.holds.size) return;
    this.suspended = false;
    if (this.wasPlayingBeforeSuspend && this.audio) {
      this.selfPaused = false;
      this.audio.play()
        .then(() => this.playing.set(true))
        .catch(() => this.playing.set(false));
    }
    this.wasPlayingBeforeSuspend = false;
  }
}
