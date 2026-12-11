import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Movie } from '../../core/models/movie';
import { FilmLayout } from '../layout/film-layout';

@Component({
  selector: 'app-rating-editor', imports: [FilmLayout, RouterLink],
  templateUrl: './rating-editor.html',
})
export class RatingEditor {
  readonly movie = input.required<Movie>();
  // TODO: Load the user's existing rating and enable the star picker when rating writes are available.
}
