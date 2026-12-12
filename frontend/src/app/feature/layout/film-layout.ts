import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { BrowseHistory } from '../../core/browse-history';
import { Movie } from '../../core/models/movie';
import { MoviePoster } from '../catalog/movie-poster';

@Component({
  selector: 'app-film-layout', imports: [MoviePoster, RouterLink],
  template: `@if (backdrop(); as url) {
    <div class="backdrop" aria-hidden="true"><img [src]="url" alt="" /></div>
  }
  <main class="frame workspace">
    @if (origin(); as list) {
      <a class="back" [href]="history.href(list)" (click)="history.back($event, list)"><svg class="icon" aria-hidden="true"><use href="icons.svg#left" /></svg>{{ list.label }}</a>
    } @else {
      <a class="back" [routerLink]="backTo() ?? '/'"><svg class="icon" aria-hidden="true"><use href="icons.svg#left" /></svg>{{ backLabel() }}</a>
    }
    <div class="spread"><aside aria-label="Featured artwork"><app-movie-poster [movie]="movie()" [lead]="true" />
      <div class="plate"><span>NEO4FLIX / FILM ARCHIVE</span><span>{{ movie().releaseYear ?? movie().releaseDate?.slice(0, 4) }}</span></div></aside>
      <section class="copy"><ng-content /></section></div>
  </main>`,
  styleUrl: './film-layout.scss',
})
export class FilmLayout {
  readonly movie = input.required<Movie>();
  readonly backdrop = input<string | null>(null);
  readonly backTo = input<string | string[]>();
  readonly backLabel = input('Back to catalog');
  protected readonly history = inject(BrowseHistory);
  protected readonly origin = computed(() => {
    const list = this.history.origin();
    return !this.backTo() && list?.movieId === this.movie().id ? list : null;
  });
}
