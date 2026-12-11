import { DecimalPipe } from '@angular/common';
import { Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Movie } from '../../core/models/movie';
import { movieRating } from './movie-format';
import { MoviePoster } from './movie-poster';

@Component({
  selector: 'app-movie-card',
  imports: [DecimalPipe, MoviePoster, RouterLink],
  templateUrl: './movie-card.html',
  styleUrl: './movie-card.scss',
})
export class MovieCard {
  readonly movie = input.required<Movie>();
  protected readonly rating = computed(() => movieRating(this.movie()));
}
