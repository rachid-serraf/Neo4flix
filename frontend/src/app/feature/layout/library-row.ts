import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LibraryMovie } from '../../core/models/library';
import { MoviePoster } from '../catalog/movie-poster';

@Component({
  selector: 'li[appLibraryRow]', imports: [MoviePoster, RouterLink],
  template: `<a class="film" [routerLink]="['/movies', entry().movieId]">
      <app-movie-poster [movie]="entry()" aria-hidden="true" /><strong>{{ entry().title || 'Untitled movie' }}</strong>
    </a><div class="metadata"><ng-content select="[metadata]" /></div><div class="action-row"><ng-content /></div>`,
  styles: `:host { display: flex; flex-wrap: wrap; align-items: center; gap: var(--g-md) var(--g-lg);
      padding: var(--g-md); background: var(--surface-low); border: 1px solid var(--hairline); border-radius: var(--r-md); }
    .film { flex: 1 1 16rem; min-width: 0; display: flex; align-items: center; gap: var(--g-md); overflow-wrap: anywhere; }
    .film:hover strong { text-decoration: underline; } app-movie-poster { flex: 0 0 3.25rem; border-radius: var(--r-sm); }
    .metadata { color: var(--on-surface-variant); font-size: .875rem; }`,
})
export class LibraryRow {
  readonly entry = input.required<LibraryMovie>();
}
