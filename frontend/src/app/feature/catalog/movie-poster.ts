import { Component, input } from '@angular/core';
import { Movie } from '../../core/models/movie';
import { ArtworkTheme } from '../theme/artwork-theme';

@Component({
  selector: 'app-movie-poster', imports: [ArtworkTheme],
  template: `@let film = movie();
    <img [appArtworkTheme]="lead()" [artworkSource]="film.posterUrl || film.backdropUrl || null"
      width="360" height="540" [attr.loading]="lead() ? 'eager' : 'lazy'" alt="" />
    <div class="placeholder" aria-hidden="true"><svg class="icon"><use href="icons.svg#ticket" /></svg>
      <span>{{ film.title }}</span></div>`,
  styleUrl: './movie-poster.scss',
})
export class MoviePoster {
  readonly movie = input.required<Pick<Movie, 'title' | 'posterUrl'> & Partial<Pick<Movie, 'backdropUrl'>>>();
  readonly lead = input(false);
}
