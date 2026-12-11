import { Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MoviePreview, ratingPreviews } from '../catalog/movie-previews';
import { FilmLayout } from '../layout/film-layout';
import { StarPicker } from './star-picker';

@Component({
  selector: 'app-rating-editor', imports: [FilmLayout, StarPicker, RouterLink],
  templateUrl: './rating-editor.html',
})
export class RatingEditor {
  readonly movie = input.required<MoviePreview>();
  protected readonly previous = computed(() => ratingPreviews.find(entry => entry.movie.id === this.movie().id)?.stars ?? 0);
}
