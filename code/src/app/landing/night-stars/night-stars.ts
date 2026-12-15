import { ChangeDetectionStrategy, Component } from '@angular/core';
import { NIGHT_STARS } from './night-stars.data';

/**
 * Subtle twinkling stars in the NIGHT scene's sky (landing renders this only
 * when the night scene is active and settled).
 *
 * Positions come from artifacts/make-night-stars.py, which places them on
 * clear sky only (not on clouds, palms, the moon's glow, the window frames or
 * below the horizon) and makes stars higher in the sky slightly brighter than
 * those near the horizon; most are faint pinpricks, a few stand out, with a
 * slight warm/blue tint variation. Regenerate the data file with that script if the
 * night background changes.
 *
 * Each star is a pinpoint with a tiny bloom, positioned in % of the scene and sized in
 * container units (.scene is container-type: inline-size), so it tracks the
 * scene at any viewport. The twinkle is an irregular opacity flicker (like
 * atmospheric scintillation) with a per-star duration + offset, so no two
 * stars pulse together. Opacity-only animation stays on the compositor.
 */
@Component({
  selector: 'app-night-stars',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @for (s of stars; track $index) {
      <span class="star" [class.warm]="s[6] === 1" [class.blue]="s[6] === 2"
            [style.left.%]="s[0]" [style.top.%]="s[1]"
            [style.--b]="s[2]" [style.--s]="s[3]"
            [style.animation-duration.s]="s[4]" [style.animation-delay.s]="s[5]"></span>
    }
  `,
  styles: `
    :host {
      position: absolute;
      inset: 0;
      pointer-events: none;
      animation: ns-fade-in 1.2s ease-out both;
    }
    .star {
      position: absolute;
      /* Pinpoint: scene px -> container units (1 scene px = 100/1670 cqw),
         never below 1 device-ish px so it doesn't vanish on small screens. */
      width: max(1px, calc(var(--s) * 2 * 0.0599cqw));
      aspect-ratio: 1;
      translate: -50% -50%;
      border-radius: 50%;
      --c: 236, 240, 255;
      background: rgb(var(--c));
      /* tiny atmospheric bloom, not a disc */
      box-shadow: 0 0 calc(var(--s) * 2.2 * 0.0599cqw) rgba(var(--c), 0.55);
      opacity: var(--b);
      animation-name: ns-twinkle;
      animation-timing-function: ease-in-out;
      animation-iteration-count: infinite;
    }
    .star.warm { --c: 255, 238, 214; }
    .star.blue { --c: 214, 226, 255; }
    /* Gentle, irregular scintillation: shallow uneven dips, never out. */
    @keyframes ns-twinkle {
      0%   { opacity: var(--b); }
      17%  { opacity: calc(var(--b) * 0.72); }
      31%  { opacity: calc(var(--b) * 0.95); }
      52%  { opacity: calc(var(--b) * 0.65); }
      68%  { opacity: var(--b); }
      84%  { opacity: calc(var(--b) * 0.8); }
      100% { opacity: var(--b); }
    }
    @keyframes ns-fade-in {
      from { opacity: 0; }
      to { opacity: 1; }
    }
    @media (prefers-reduced-motion: reduce) {
      .star { animation: none; }
    }
  `,
})
export class NightStars {
  readonly stars = NIGHT_STARS;
}
