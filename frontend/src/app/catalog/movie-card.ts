import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MoviePoster } from './movie-poster';
import { WatchlistButton } from '../watchlist/watchlist-button';
import { MoviePreview } from './movie-previews';

@Component({
  selector: 'app-movie-card',
  imports: [MoviePoster, RouterLink, WatchlistButton],
  templateUrl: './movie-card.html',
  styleUrl: './movie-card.scss',
})
export class MovieCard {
  readonly movie = input.required<MoviePreview>();
  readonly match = input<number>();
  readonly reason = input('');
}
