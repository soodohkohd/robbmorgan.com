import { Component, ElementRef, afterNextRender, computed, inject, input, output, viewChild } from '@angular/core';
import { PLACES, type Look, type Place } from './rooms.data';

/* THE MAP: the blueprint the apartment was built from (public/rooms/blueprint.svg, artifacts/apartment/make-blueprint.mjs),
 * with its rooms to click and a mark where the visitor stands and which way they look. A native modal dialog: it lies over
 * everything, keeps the keyboard inside, closes on Escape and gives the focus back to the Map button by itself. */
const VIEW = { x: 0, y: 120, w: 1200, h: 890 };                       // the drawing's viewBox
const px = (x: number) => 140 + x * 20, py = (y: number) => 330 + y * 20;   // feet on the plan -> the drawing's units
/** Where the camera of each room stands (feet), as in make-rooms.py; `turn`: its heading, clockwise from the sheet's top. */
const STAND = { office: [6, 7], living: [21, 12], music: [6.7, 18.2], bed: [38.5, 5.7] } as const;
const TURN = { w: 0, n: 90, e: 180, s: 270 } as const;

@Component({
  selector: 'app-house-map',
  template: `
    <dialog #d aria-labelledby="map-title" (close)="closed.emit()" (click)="outside($event)">
      <div class="sheet">
        <img src="/rooms/blueprint.svg" alt="" draggable="false" />
        <h2 id="map-title">The apartment</h2>
        @for (p of spots; track p.key) {
          <button type="button" [class.shut]="!p.to" [class.here]="p.key === here()" [attr.data-place]="p.key" [attr.aria-disabled]="p.to ? null : true"
            [attr.aria-current]="p.key === here() ? 'location' : null" [style.left.%]="p.l" [style.top.%]="p.t" [style.width.%]="p.w" [style.height.%]="p.h" (click)="choose(p)">
            <span [style.left.%]="p.tx" [style.top.%]="p.ty">{{ p.name }}@if (!p.to) {<small>not open yet</small>}</span>
          </button>
        }
        <svg class="you" [attr.viewBox]="'0 120 1200 890'" aria-hidden="true">
          <text x="1092" y="254">N</text>
          <g [attr.transform]="mark()">
            <path d="M0 0L-46 -78A92 92 0 0 1 46 -78Z" /><circle class="ring" r="17" /><circle r="11" />
          </g>
        </svg>
        <button type="button" class="x" aria-label="Close the map" (click)="shut()"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg></button>
      </div>
    </dialog>
  `,
  styleUrl: './house-map.scss',
})
export class HouseMap {
  at = input.required<Look>();
  jump = output<Look>();
  closed = output<void>();
  private d = viewChild.required<ElementRef<HTMLDialogElement>>('d');
  private host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  protected spots = PLACES.map(p => {
    const [x0, y0, x1, y1] = p.area, [tx, ty] = p.text;
    return { ...p, l: (px(x0) - VIEW.x) / VIEW.w * 100, t: (py(y0) - VIEW.y) / VIEW.h * 100, w: (x1 - x0) * 20 / VIEW.w * 100, h: (y1 - y0) * 20 / VIEW.h * 100,
      tx: (tx - x0) / (x1 - x0) * 100, ty: (ty - y0) / (y1 - y0) * 100 };
  });
  protected here = computed(() => this.at().room);
  protected mark = computed(() => { const l = this.at(), [x, y] = STAND[l.room]; return `translate(${px(x)} ${py(y)}) rotate(${TURN[l.dir]})`; });

  constructor() {
    afterNextRender(() => {
      this.d().nativeElement.showModal();
      this.host.querySelector<HTMLElement>('.here')?.focus({ preventScroll: true });
    });
  }
  protected choose(p: Place): void { if (p.to) { this.jump.emit(p.to); this.shut(); } }
  protected shut(): void { this.d().nativeElement.close(); }
  /** A click on the dark round the sheet. */
  protected outside(ev: MouseEvent): void { if (ev.target === this.d().nativeElement) this.shut(); }
}
