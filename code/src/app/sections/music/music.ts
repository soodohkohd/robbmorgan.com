import {
  AfterViewInit,
  Component,
  DestroyRef,
  ElementRef,
  effect,
  inject,
  signal,
  viewChild,
  viewChildren,
} from '@angular/core';
import { SectionShell } from '../section-shell/section-shell';
import { AmbientAudioService } from '../../ambient-audio.service';
import { Analytics } from '../../analytics.service';
import { RoomMusic } from '../../landing/rooms/room-music';
import { TRACKS, type Track } from './tracks';

@Component({
  selector: 'app-music',
  imports: [SectionShell],
  templateUrl: './music.html',
  styleUrl: './music.scss',
})
export class Music implements AfterViewInit {
  private destroyRef = inject(DestroyRef);
  private ambient = inject(AmbientAudioService);
  private analytics = inject(Analytics);
  private room = inject(RoomMusic);

  constructor() {
    // Pause the desk-scene ambient track while the Music page is
    // mounted (so it doesn't fight the tracks the user plays here),
    // and resume it on the way back to the desk.
    this.ambient.suspend();
    this.destroyRef.onDestroy(() => this.ambient.resume());
    // A song brought along from the music room, started again in its player: this page's own makes way.
    effect(() => { if (this.room.playing()) this.audios().forEach(a => a.nativeElement.pause()); });
  }

  readonly ledeHtml =
    'A small catalogue of original songs. The lyrics are mine. The music was ' +
    'made with AI using ' +
    '<a href="https://suno.com/@morganizedchaos" ' +
    'target="_blank" rel="noopener noreferrer">Suno</a>. ' +
    'Press play and have a listen.';

  readonly tracks = TRACKS;

  /** Tracks rendered in the template — filters out anything flagged hidden. */
  readonly visibleTracks = this.tracks.filter(t => !t.hidden);

  private audios = viewChildren<ElementRef<HTMLAudioElement>>('audioEl');
  private videoEl = viewChild<ElementRef<HTMLVideoElement>>('videoEl');

  /** Track whose music-video modal is currently open, or null. */
  modalTrack = signal<Track | null>(null);

  /** Zero-padded 2-digit track number for display ("01", "02", … "09"). */
  trackNumber(i: number): string {
    return String(i + 1).padStart(2, '0');
  }

  /** When one track starts, pause any others so only one plays at a time. */
  onPlay(ev: Event): void {
    this.room.pause();
    const playing = ev.target as HTMLAudioElement;
    this.audios().forEach(ref => {
      if (ref.nativeElement !== playing) ref.nativeElement.pause();
    });
    const src = playing.getAttribute('src') ?? '';
    const title = this.tracks.find(t => t.src === src)?.title;
    if (title) this.analytics.track('music_play', { title });
  }

  /** Open the video modal for a track that has a videoUrl. Pauses every
   *  audio first so it doesn't fight the video for the speakers. */
  openVideo(track: Track): void {
    if (!track.videoUrl) return;
    this.room.pause();
    this.audios().forEach(ref => ref.nativeElement.pause());
    this.modalTrack.set(track);
    this.analytics.track('music_video_open', { title: track.title });
    // iOS Safari often ignores the autoplay attribute when the <video>
    // is added via conditional render — explicitly play() after the
    // element is in the DOM so the user-gesture token still applies.
    setTimeout(() => {
      this.videoEl()?.nativeElement.play().catch(() => {
        /* autoplay blocked — user can still tap the play control. */
      });
    }, 0);
  }

  closeVideo(): void {
    const vid = this.videoEl()?.nativeElement;
    if (vid) {
      vid.pause();
      vid.currentTime = 0;
    }
    this.modalTrack.set(null);
  }

  ngAfterViewInit(): void {
    if (typeof window === 'undefined') return;
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape' && this.modalTrack()) this.closeVideo();
    };
    window.addEventListener('keydown', onKey);
    this.destroyRef.onDestroy(() => window.removeEventListener('keydown', onKey));
  }
}
