/** Robb's songs: the Music page's list, and the covers on the music room's wall (landing/rooms), in this order. */
export interface Track {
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

export const TRACKS: readonly Track[] = [
  { title: "Codin' in Cali",   src: '/audio/codin-in-cali.mp3',   cover: '/audio/codin-in-cali.jpg',  style: 'West Coast G-Funk' },
  { title: "SoCal Livin'",     src: '/audio/socal-livin.mp3',     cover: '/audio/socal-livin.webp',    style: 'West Coast G-Funk' },
  { title: 'Long Way Home',    src: '/audio/long-way-home.mp3',   cover: '/audio/long-way-home.jpg',  style: 'Midwest Hip Hop' },
  { title: 'Just Like Me',     src: '/audio/just-like-me.mp3',    cover: '/audio/just-like-me.jpg',   style: 'Soulful Blues Rock' },
  { title: 'Sweetest Love',    src: '/audio/sweetest-love.mp3',   cover: '/audio/sweetest-love.jpg',  style: 'Contemporary Acoustic Pop' },
  { title: 'Whispers of Time', src: '/audio/whispers-of-time.mp3', cover: '/audio/whispers-of-time.jpg', style: 'Midwest Hip Hop', subtitle: 'Soundtrack' },
  { title: 'Come Back Home',   src: '/audio/come-back-home.mp3',  cover: '/audio/come-back-home.jpg', style: 'Soulful Piano Ballad' },
  { title: 'Floating',         src: '/audio/floating.mp3',        cover: '/audio/floating.jpg',       style: 'Alt-Pop' },
];
