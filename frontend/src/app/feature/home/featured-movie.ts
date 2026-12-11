import { DecimalPipe } from '@angular/common';
import { Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Movie } from '../../core/models/movie';
import { formatRuntime, movieRating } from '../catalog/movie-format';
import { ArtworkTheme } from '../theme/artwork-theme';

@Component({
  selector: 'app-featured-movie', imports: [DecimalPipe, RouterLink, ArtworkTheme],
  templateUrl: './featured-movie.html', styleUrl: './featured-movie.scss',
})
export class FeaturedMovie {
  readonly movie = input.required<Movie | null>();
  protected readonly runtime = computed(() => formatRuntime(this.movie()?.runtime ?? null));
  protected readonly rating = computed(() => movieRating(this.movie()));
}
