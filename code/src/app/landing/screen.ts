import { computed, signal } from '@angular/core';

/* WHICH LANDING A SCREEN GETS. A phone held upright: the cards. A phone turned on its side: the scene itself, over the whole width
 * of the screen (Robb, Dec 31 2026), scrolled up and down where the screen is less tall than it. Everything else: the scene, whole.
 * The style sheets have the same two queries (landing.scss, styles.scss "LANDING — a phone on its side", rooms.scss, section-shell.scss). */
const WIDE = '(orientation: landscape) and (pointer: coarse) and (max-height: 500px)', CARDS = '(max-width: 759px)';
const watch = (query: string) => {
  const m = typeof matchMedia === 'function' ? matchMedia(query) : null, on = signal(m?.matches ?? false);
  m?.addEventListener?.('change', () => on.set(m.matches));
  return on.asReadonly();
};
const small = watch(CARDS);
/** A phone on its side. */
export const phoneWide = watch(WIDE);
/** The cards: no scene, no rooms. */
export const cards = computed(() => small() && !phoneWide());

/** While the scene fills a phone: its picture may run under the camera's notch (the buttons keep clear of it), and where the
 *  browser allows it (Android; an iPhone only for films) the first tap takes the whole screen. Turned upright again, or closed
 *  by hand, it stays closed until the phone is next turned. Returns what undoes it. */
export function fillPhone(): () => void {
  const meta = document.querySelector<HTMLMetaElement>('meta[name="viewport"]'), was = meta?.content ?? '';
  if (meta) meta.content = `${was}, viewport-fit=cover`;
  const whole = (ev: Event) => {
    if ((ev.target as Element).closest('.hotspot, .thing')) return;      // (that one may be off to another page)
    removeEventListener('click', whole, true); if (document.fullscreenEnabled && !document.fullscreenElement) void document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => undefined);
  };
  addEventListener('click', whole, true);
  return () => { removeEventListener('click', whole, true); if (meta) meta.content = was; if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined); };
}
if (typeof document !== 'undefined' && typeof matchMedia === 'function') matchMedia('(orientation: portrait)').addEventListener?.('change', e => { if (e.matches && document.fullscreenElement) void document.exitFullscreen().catch(() => undefined); });

/** A tap on something that a finger may only be brushing past (the glass, which knocks): a mouse's as it goes down, a finger's once
 *  it has turned out to be a tap and not a swipe. Bind to both pointerdown and click. */
let finger = false;
export function isTap(ev: Event): boolean {
  if (ev.type === 'pointerdown') { finger = (ev as PointerEvent).pointerType === 'touch'; return !finger; }
  const tap = finger; finger = false; return tap;
}
