import { DatePipe } from '@angular/common';
import { Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MoviePreview, ratingPreviews } from '../catalog/movie-previews';
import { FilmLayout } from '../layout/film-layout';
import { WatchlistButton } from '../watchlist/watchlist-button';

@Component({
  selector: 'app-movie-details', imports: [DatePipe, RouterLink, FilmLayout, WatchlistButton],
  templateUrl: './movie-details.html', styleUrl: './movie-details.scss',
})
export class MovieDetails {
  readonly movie = input.required<MoviePreview>();
  protected readonly own = computed(() => ratingPreviews.find(entry => entry.movie.id === this.movie().id));
}
