import { Component, ElementRef, afterNextRender, computed, inject, input, output, viewChild } from '@angular/core';
import { PLACES, VIEWS, same, type Dir, type Look, type Place, type Room } from './rooms.data';

/* THE MAP: the blueprint the apartment was built from (public/rooms/blueprint.svg, artifacts/apartment/make-blueprint.mjs),
 * with its rooms to click and a mark where the visitor stands and which way they look. A native modal dialog: it lies over
 * everything, keeps the keyboard inside, closes on Escape and gives the focus back to the Map button by itself. */
const VIEW = { x: 0, y: 120, w: 1200, h: 890 };                       // the drawing's viewBox
const px = (x: number) => 140 + x * 20, py = (y: number) => 330 + y * 20;   // feet on the plan -> the drawing's units
/** Where the camera of each room stands (feet), as in make-rooms.py; `turn`: its heading, clockwise from the sheet's top. */
const STAND = { office: [6, 7], living: [21, 12], music: [6.7, 18.2], bed: [38.5, 5.7], kitchen: [24.5, 25.8], balcony: [21, 2.4] } as const;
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
        <!-- which way to look (Robb): four arrows where one stands in each room -->
        @for (v of looks; track v.key) {
          <button type="button" class="look" [class.now]="now(v.to)" [style.left.%]="v.l" [style.top.%]="v.t" [style.--x]="v.x" [style.--y]="v.y" [attr.data-look]="v.key" [attr.aria-label]="v.room + ', looking at ' + v.name" [attr.aria-current]="now(v.to) ? 'true' : null" (click)="pick(v.to)">
            <svg viewBox="-12 -12 24 24" aria-hidden="true"><path [attr.transform]="'rotate(' + v.turn + ')'" d="M0 -7.5L7 5.5L0 2.4L-7 5.5Z" /></svg><i>{{ v.name }}</i>
          </button>
        }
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
  protected looks = (Object.keys(VIEWS) as Room[]).flatMap(room => (['w', 'n', 'e', 's'] as Dir[]).map(dir => {
    const [x, y] = STAND[room], a = TURN[dir] * Math.PI / 180;
    return { key: `${room}-${dir}`, room: PLACES.find(p => p.key === room)!.name, name: VIEWS[room][dir].name, to: { room, dir } as Look, turn: TURN[dir], x: Math.sin(a).toFixed(0), y: (-Math.cos(a)).toFixed(0), l: (px(x) - VIEW.x) / VIEW.w * 100, t: (py(y) - VIEW.y) / VIEW.h * 100 };
  }));
  protected now(l: Look): boolean { return same(l, this.at()); }
  protected here = computed(() => this.at().room);
  protected mark = computed(() => { const l = this.at(), [x, y] = STAND[l.room]; return `translate(${px(x)} ${py(y)}) rotate(${TURN[l.dir]})`; });

  constructor() {
    afterNextRender(() => {
      this.d().nativeElement.showModal();
      this.host.querySelector<HTMLElement>('.here')?.focus({ preventScroll: true });
    });
  }
  protected pick(l: Look): void { this.jump.emit(l); this.shut(); }
  protected choose(p: Place): void { if (p.to) { this.jump.emit(p.to); this.shut(); } }
  protected shut(): void { this.d().nativeElement.close(); }
  /** A click on the dark round the sheet. */
  protected outside(ev: MouseEvent): void { if (ev.target === this.d().nativeElement) this.shut(); }
}
