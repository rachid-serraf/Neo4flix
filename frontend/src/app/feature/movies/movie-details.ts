import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Movie } from '../../core/models/movie';
import { formatRuntime } from '../catalog/movie-format';
import { FilmLayout } from '../layout/film-layout';

@Component({
  selector: 'app-movie-details', imports: [DatePipe, DecimalPipe, RouterLink, FilmLayout],
  templateUrl: './movie-details.html', styleUrl: './movie-details.scss',
})
export class MovieDetails {
  readonly movie = input.required<Movie>();
  protected readonly runtime = computed(() => formatRuntime(this.movie().runtime));
  protected readonly imdbTitleId = computed(() => {
    const digits = this.movie().imdbId?.trim().match(/^(?:tt)?(\d+)$/i)?.[1];
    return digits ? `tt${digits.padStart(7, '0')}` : null;
  });
}
