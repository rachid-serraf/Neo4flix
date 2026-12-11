import { Component, input, linkedSignal } from '@angular/core';
import { MoviePreview, watchlistPreview } from '../catalog/movie-previews';

@Component({
  selector: 'app-watchlist-button',
  template: `<label [class.compact]="compact()">
    <input #toggle type="checkbox" [checked]="checked()" (change)="checked.set(toggle.checked)" [attr.aria-label]="movie().title + ' in watchlist'" />
    <svg class="icon" aria-hidden="true"><use href="icons.svg#heart" /></svg>
    @if (!compact()) { <span class="off">Save to watchlist</span><span class="on">On your watchlist</span> }
  </label>`,
  styles: `:host { display: inline-flex; } label { position: relative; display: inline-flex; gap: 8px; align-items: center; justify-content: center; min-height: 42px; padding: 8px 16px; border: 1px solid var(--hairline); border-radius: var(--r-full); background: var(--surface-high); font-size: 14px; font-weight: 600; cursor: pointer; }
    label.compact { width: 38px; min-height: 38px; padding: 0; background: color-mix(in srgb, var(--surface-lowest) 85%, transparent); }
    input { margin: 0; position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; cursor: pointer; }
    label:has(:focus-visible) { outline: 2px solid var(--accent); outline-offset: 2px; }
    label:has(:checked) { color: var(--accent); border-color: var(--accent); } .on, input:checked ~ .off { display: none; } input:checked ~ .on { display: inline; }`,
})
export class WatchlistButton {
  readonly movie = input.required<MoviePreview>();
  readonly compact = input(false);
  protected readonly checked = linkedSignal(() => watchlistPreview.some(film => film.id === this.movie().id));
}
