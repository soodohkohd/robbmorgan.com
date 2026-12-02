import {
  AfterViewInit,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  signal,
  viewChild,
  viewChildren,
} from '@angular/core';
import { SectionShell } from '../section-shell/section-shell';
import { AmbientAudioService } from '../../ambient-audio.service';
import { Analytics } from '../../analytics.service';

interface Track {
  title: string;
  src: string;
  cover: string;
  /** Genre / sub-genre label (e.g. "Alt-Pop"). */
  style?: string;
  /** Secondary tag (e.g. "Soundtrack") shown alongside the style. */
  subtitle?: string;
  /** Keep the entry but skip rendering it (assets stay in place). */
  hidden?: boolean;
  /** Optional music-video easter egg. When set, clicking the cover
   *  opens a modal player and pauses any audio currently playing. */
  videoUrl?: string;
}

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

  constructor() {
    // Pause the desk-scene ambient track while the Music page is
    // mounted (so it doesn't fight the tracks the user plays here),
    // and resume it on the way back to the desk.
    this.ambient.suspend();
    this.destroyRef.onDestroy(() => this.ambient.resume());
  }

  readonly ledeHtml =
    'A small catalogue of original songs — my lyrics mixed with AI-generated ' +
    'vocals, produced with ' +
    '<a href="https://suno.com/@morganizedchaos" ' +
    'target="_blank" rel="noopener noreferrer">Suno</a>. ' +
    'Press play and have a listen.';

  readonly tracks: readonly Track[] = [
    { title: "Codin' in Cali",   src: '/audio/codin-in-cali.mp3',   cover: '/audio/codin-in-cali.jpg',  style: 'West Coast G-Funk' },
    { title: "SoCal Livin'",     src: '/audio/socal-livin.mp3',     cover: '/audio/socal-livin.webp',    style: 'West Coast G-Funk' },
    { title: 'Long Way Home',    src: '/audio/long-way-home.mp3',   cover: '/audio/long-way-home.jpg',  style: 'Midwest Hip Hop' },
    { title: 'Just Like Me',     src: '/audio/just-like-me.mp3',    cover: '/audio/just-like-me.jpg',   style: 'Soulful Blues Rock', videoUrl: 'https://robbmorganmedia.blob.core.windows.net/media/just-like-me.mp4' },
    { title: 'Sunshine Song',    src: '/audio/sunshine-song.mp3',   cover: '/audio/sunshine-song.jpg',  style: 'Acoustic Piano Pop', videoUrl: 'https://robbmorganmedia.blob.core.windows.net/media/sunshine-song.mp4' },
    { title: 'Sweetest Love',    src: '/audio/sweetest-love.mp3',   cover: '/audio/sweetest-love.jpg',  style: 'Contemporary Acoustic Pop' },
    { title: 'Whispers of Time', src: '/audio/whispers-of-time.mp3', cover: '/audio/whispers-of-time.jpg', style: 'Midwest Hip Hop', subtitle: 'Soundtrack' },
    { title: 'Come Back Home',   src: '/audio/come-back-home.mp3',  cover: '/audio/come-back-home.jpg', style: 'Soulful Piano Ballad' },
    { title: 'Floating',         src: '/audio/floating.mp3',        cover: '/audio/floating.jpg',       style: 'Alt-Pop' },
  ];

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
