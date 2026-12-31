import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { seasonalShown } from '../../seasonal';

/**
 * Thanksgiving on the desk (theme `thanksgiving`, Nov 1-30):
 *  - `thanksgiving-pumpkins`: Robb's pumpkin photo (whole, upright, side-on),
 *    cut off its white by artifacts/thanksgiving/make-pumpkins.py and
 *    otherwise unmodified (no added shading); its shadow on the book is drawn here, sitting on top of the book stack, big enough that
 *    its base nearly covers the top book.
 *  (The leaf garland hangs on the balcony's roof: rooms/roof-garland.ts.)
 * Lit per time of day like the other desk decorations (backlit by the
 * window). Scene px, 1 px = 100/1670 cqw.
 */
@Component({
  selector: 'app-thanksgiving',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[attr.data-time]': 'time()' },
  template: `
    @if (pumpkinsOn()) {
      <!-- its shadow on the top book (scene px), clipped to the cover. Light
           from the window behind it on the right, like the coffee mug: a dark
           contact line under the base, a shade under it, and a soft cast that
           falls toward the viewer and to the LEFT -->
      <svg class="pumpkin-shadow" viewBox="0 0 1670 941" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <clipPath id="tg-cover"><polygon points="1200,438 1466,464 1445,498 1135,473" /></clipPath>
          <filter id="tg-cast" x="-50%" y="-300%" width="200%" height="700%"><feGaussianBlur stdDeviation="7" /></filter>
          <filter id="tg-under" x="-50%" y="-300%" width="200%" height="700%"><feGaussianBlur stdDeviation="3.5" /></filter>
          <filter id="tg-front" x="-20%" y="-100%" width="140%" height="300%"><feGaussianBlur stdDeviation="3" /></filter>
          <linearGradient id="tg-front-g" gradientUnits="userSpaceOnUse" x1="1188" y1="0" x2="1390" y2="0">
            <stop offset="0" stop-color="#1a0905" stop-opacity="0" />
            <stop offset="0.22" stop-color="#1a0905" stop-opacity="0.38" />
            <stop offset="0.6" stop-color="#1a0905" stop-opacity="0.62" />
            <stop offset="0.88" stop-color="#1a0905" stop-opacity="0.5" />
            <stop offset="1" stop-color="#1a0905" stop-opacity="0.15" />
          </linearGradient>
          <filter id="tg-touch" x="-30%" y="-300%" width="160%" height="700%"><feGaussianBlur stdDeviation="1.4" /></filter>
        </defs>
        <g clip-path="url(#tg-cover)">
          <!-- shapes drawn for the pumpkin at x 1202; shifted with it (the cover clip stays put) -->
          <g transform="translate(10 0)">
          <!-- the shade in FRONT of the base, out to the cover's front edge
               (the clip makes it end exactly at the edge) -->
          <path d="M1186,471 C1230,466 1320,470 1392,480 L1396,512 L1180,512 Z" fill="url(#tg-front-g)" filter="url(#tg-front)" />
          <ellipse class="cast" cx="1232" cy="473" rx="118" ry="11" transform="rotate(5.5 1232 473)" filter="url(#tg-cast)" />
          <ellipse class="under" cx="1292" cy="475" rx="78" ry="7" transform="rotate(5.5 1292 475)" filter="url(#tg-under)" />
          <ellipse class="touch" cx="1314" cy="476.5" rx="58" ry="2.6" filter="url(#tg-touch)" />
          </g>
        </g>
      </svg>
      <img class="pumpkins" src="/thanksgiving/pumpkin.webp" alt="" aria-hidden="true" />
      <!-- shading ON the pumpkin, like the pot by the curtain: the left side
           (away from the window light behind / right) in shade. A separate
           layer masked to the pumpkin's own shape, so the photo is untouched -->
      <div class="pumpkin-shade" aria-hidden="true"></div>
    }
  `,
  styles: `
    :host { display: contents; }
    /* the pumpkin sprite (296 x 292, the pumpkin itself) at 225 scene px
       wide, centred on the top book, its base on the cover at y ~470 */
    .pumpkins {
      position: absolute; pointer-events: none;
      left: calc(1212 * 0.05988cqw); top: calc(256 * 0.05988cqw);
      width: calc(225 * 0.05988cqw);
      /* the original photo as-is by day (no grade); evening / night below */
    }
    .pumpkin-shade {
      position: absolute; pointer-events: none;
      left: calc(1212 * 0.05988cqw); top: calc(256 * 0.05988cqw);
      width: calc(225 * 0.05988cqw); aspect-ratio: 296 / 292;
      -webkit-mask: url(/thanksgiving/pumpkin.webp) 0 0 / 100% 100% no-repeat;
      mask: url(/thanksgiving/pumpkin.webp) 0 0 / 100% 100% no-repeat;
      background:
        linear-gradient(to right, rgba(45, 16, 4, 0.78) 0%, rgba(45, 16, 4, 0.58) 20%, rgba(45, 16, 4, 0.3) 46%, rgba(45, 16, 4, 0.1) 63%, rgba(45, 16, 4, 0) 74%),
        radial-gradient(120% 60% at 15% 100%, rgba(40, 14, 4, 0.38), rgba(40, 14, 4, 0) 72%);
      mix-blend-mode: multiply;
    }
    .pumpkin-shadow { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; mix-blend-mode: multiply; }
    .cast { fill: #1a0905; opacity: 0.75; }
    .under { fill: #120603; opacity: 0.8; }
    .touch { fill: #050201; opacity: 0.95; }
    /* softer by night: little direct light, so less contrast */
    :host([data-time='night']) .pumpkin-shadow { opacity: 0.7; }
    :host([data-time='evening']) .pumpkins { filter: sepia(0.5) saturate(1.5) hue-rotate(-16deg) brightness(0.78) blur(0.3px); }
    /* night: a darker version of the evening look (not grey) */
    :host([data-time='night']) .pumpkins { filter: sepia(0.5) saturate(1.3) hue-rotate(-16deg) brightness(0.34) blur(0.3px); }
  `,
})
export class Thanksgiving {
  readonly time = input<string>('afternoon');
  readonly pumpkinsOn = computed(() => seasonalShown('thanksgiving-pumpkins'));
}
