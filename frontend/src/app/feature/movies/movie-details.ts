import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, inject, input } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { Movie } from '../../core/models/movie';
import { AuthService } from '../../core/service/auth.service';
import { RatingService } from '../../core/service/rating.service';
import { WatchlistService } from '../../core/service/watchlist.service';
import { LibraryFeedback } from '../../shared/library-feedback';
import { LibrarySignIn } from '../../shared/library-sign-in';
import { formatRuntime } from '../catalog/movie-format';
import { FilmLayout } from '../layout/film-layout';

@Component({
  selector: 'app-movie-details', imports: [DatePipe, DecimalPipe, RouterLink, FilmLayout, LibraryFeedback, LibrarySignIn],
  templateUrl: './movie-details.html', styleUrl: './movie-details.scss',
})
export class MovieDetails {
  readonly movie = input.required<Movie>();
  protected readonly auth = inject(AuthService);
  protected readonly list = inject(WatchlistService);
  private readonly ratings = inject(RatingService);
  protected readonly summary = rxResource({
    params: () => this.auth.token() ? { token: this.auth.token(), id: this.movie().id } : undefined,
    stream: ({ params }) => this.ratings.summary(params.id),
  });
  protected readonly community = computed(() => this.summary.hasValue() ? this.summary.value() : this.movie());
  protected readonly runtime = computed(() => formatRuntime(this.movie().runtime));
  protected readonly imdbTitleId = computed(() => {
    const digits = this.movie().imdbId?.trim().match(/^(?:tt)?(\d+)$/i)?.[1];
    return digits ? `tt${digits.padStart(7, '0')}` : null;
  });
}
