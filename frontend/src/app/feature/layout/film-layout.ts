import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Movie } from '../../core/models/movie';
import { MoviePoster } from '../catalog/movie-poster';

@Component({
  selector: 'app-film-layout', imports: [MoviePoster, RouterLink],
  template: `@if (backdrop(); as url) {
    <div class="backdrop" aria-hidden="true"><img [src]="url" alt="" /></div>
  }
  <main class="frame workspace">
    <a class="back" [routerLink]="backTo()"><svg class="icon" aria-hidden="true"><use href="icons.svg#left" /></svg>{{ backLabel() }}</a>
    <div class="spread"><aside aria-label="Featured artwork"><app-movie-poster [movie]="movie()" [lead]="true" />
      <div class="plate"><span>NEO4FLIX / FILM ARCHIVE</span><span>{{ movie().releaseYear ?? movie().releaseDate?.slice(0, 4) }}</span></div></aside>
      <section class="copy"><ng-content /></section></div>
  </main>`,
  styleUrl: './film-layout.scss',
})
export class FilmLayout {
  readonly movie = input.required<Movie>();
  readonly backdrop = input<string | null>(null);
  readonly backTo = input<string | string[]>('/');
  readonly backLabel = input('Back to catalog');
}
