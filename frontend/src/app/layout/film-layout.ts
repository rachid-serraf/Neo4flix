import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MoviePoster } from '../catalog/movie-poster';
import { MoviePreview } from '../catalog/movie-previews';

@Component({
  selector: 'app-film-layout', imports: [MoviePoster, RouterLink],
  template: `<main class="frame workspace">
    <a class="back" [routerLink]="backTo()"><svg class="icon" aria-hidden="true"><use href="icons.svg#left" /></svg>{{ backLabel() }}</a>
    <div class="spread"><aside aria-label="Featured artwork"><app-movie-poster [movie]="movie()" [lead]="true" />
      <div class="plate"><span>NEO4FLIX / FILM ARCHIVE</span><span>{{ movie().released.slice(0, 4) }}</span></div></aside>
      <section class="copy"><ng-content /></section></div>
  </main>`,
  styleUrl: './film-layout.scss',
})
export class FilmLayout {
  readonly movie = input.required<MoviePreview>();
  readonly backTo = input<string | string[]>('/');
  readonly backLabel = input('Back to catalog');
}
