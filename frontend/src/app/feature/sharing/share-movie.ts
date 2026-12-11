import { Component, input } from '@angular/core';
import { Movie } from '../../core/models/movie';
import { FilmLayout } from '../layout/film-layout';

@Component({
  selector: 'app-share-movie', imports: [FilmLayout], templateUrl: './share-movie.html',
})
export class ShareMovie {
  readonly movie = input.required<Movie>();
  // TODO: Fetch the user's friends and submit the movie recommendation when those endpoints are available.
}
