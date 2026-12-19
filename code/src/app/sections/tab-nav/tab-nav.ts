import {
  Component, ElementRef, afterRenderEffect, computed, inject, input, output, signal, viewChild,
} from '@angular/core';

/** One entry in a section page's tab nav. */
export interface TabItem {
  slug: string;
  /** Short pill text. */
  label: string;
  /** Optional numbered chip (The Desk's chapter numbers). */
  num?: number | string;
  /** Optional secondary line, shown in the "All" panel (e.g. a post date). */
  meta?: string;
  /** Work in progress: gets a small "In progress" tag instead of a
   *  different pill colour, so only the selected tab ever looks selected. */
  wip?: boolean;
}

/**
 * The one tab nav every section page uses (replaces the per-page pill rows).
 *
 * - Up to `compactAfter` items: a single row of pills in the scene-picker
 *   style. It never wraps; if it's wider than the page it scrolls sideways
 *   with soft fades at the edges, and the selected pill is kept in view.
 * - More than that: a compact bar ("‹  4 of 23 · Time   All ▾  ›") whose
 *   "All" button opens a panel listing every item in even columns.
 *
 * `variant="sub"` is the secondary look for sections INSIDE one post or
 * topic (Tension's parts, the Code page's sub-tabs): plain title-case text
 * on a thin rule with a brass underline. Always one row (never the compact
 * bar); when it overflows, ‹ › arrows appear at the ends.
 */
@Component({
  selector: 'app-tab-nav',
  templateUrl: './tab-nav.html',
  styleUrl: './tab-nav.scss',
  host: {
    '[class.sub]': "variant() === 'sub'",
    '(document:keydown.escape)': 'open.set(false)',
    '(document:pointerdown)': 'onDocPointer($event)',
    '(window:resize)': 'updateFades()',
  },
})
export class TabNav {
  readonly items = input.required<readonly TabItem[]>();
  readonly selected = input.required<string>();
  readonly ariaLabel = input('Sections');
  readonly compactAfter = input(7);
  readonly variant = input<'main' | 'sub'>('main');
  /** Emits the chosen slug (also when the current one is chosen again). */
  readonly pick = output<string>();

  readonly compact = computed(() => this.variant() === 'main' && this.items().length > this.compactAfter());
  readonly index = computed(() => Math.max(0, this.items().findIndex(i => i.slug === this.selected())));
  readonly current = computed(() => this.items()[this.index()]);
  readonly prev = computed(() => this.items()[this.index() - 1] ?? null);
  readonly next = computed(() => this.items()[this.index() + 1] ?? null);

  readonly open = signal(false);
  readonly fadeLeft = signal(false);
  readonly fadeRight = signal(false);

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly row = viewChild<ElementRef<HTMLElement>>('row');
  private readonly panel = viewChild<ElementRef<HTMLElement>>('panel');

  constructor() {
    // Row mode: keep the selected pill in view (horizontal scroll only;
    // never scrollIntoView, which would also move the page).
    afterRenderEffect(() => {
      this.selected();
      const row = this.row()?.nativeElement;
      if (!row) return;
      const active = row.querySelector<HTMLElement>('.is-active');
      if (active) {
        const left = active.offsetLeft;
        const right = left + active.offsetWidth;
        if (left < row.scrollLeft) row.scrollTo({ left: left - 24, behavior: 'smooth' });
        else if (right > row.scrollLeft + row.clientWidth) {
          row.scrollTo({ left: right - row.clientWidth + 24, behavior: 'smooth' });
        }
      }
      this.updateFades();
    });

    // Panel: move focus to the selected item when it opens.
    afterRenderEffect(() => {
      if (!this.open()) return;
      this.panel()?.nativeElement.querySelector<HTMLElement>('.is-active')?.focus({ preventScroll: true });
    });
  }

  choose(slug: string): void {
    this.open.set(false);
    this.pick.emit(slug);
  }

  updateFades(): void {
    const row = this.row()?.nativeElement;
    if (!row) return;
    this.fadeLeft.set(row.scrollLeft > 2);
    this.fadeRight.set(row.scrollLeft + row.clientWidth < row.scrollWidth - 2);
  }

  /** Sub variant's ‹ › arrows: scroll the row by most of its width. */
  scrollRow(dir: -1 | 1): void {
    const row = this.row()?.nativeElement;
    if (row) row.scrollBy({ left: dir * row.clientWidth * 0.7, behavior: 'smooth' });
  }

  onDocPointer(e: PointerEvent): void {
    if (this.open() && !this.host.nativeElement.contains(e.target as Node)) this.open.set(false);
  }
}
