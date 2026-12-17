import { DOCUMENT, DatePipe, DecimalPipe } from '@angular/common';
import { Component, DestroyRef, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, rxResource } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { errorMessage } from '../../core/http-error';
import { Movie } from '../../core/models/movie';
import { AuthService } from '../../core/service/auth.service';
import { MovieService } from '../../core/service/movie.service';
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
  private readonly movies = inject(MovieService);
  private readonly ratings = inject(RatingService);
  private readonly router = inject(Router);
  private readonly document = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly deleting = signal(false);
  protected readonly deleteError = signal<string | null>(null);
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

  protected remove(): void {
    if (this.deleting()) return;
    const film = this.movie();
    if (!this.document.defaultView?.confirm(`Delete “${film.title}”? This cannot be undone.`)) return;

    this.deleteError.set(null);
    this.deleting.set(true);
    this.movies.delete(film.id)
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.deleting.set(false)))
      .subscribe({
        next: () => void this.router.navigate(['/']),
        error: error => this.deleteError.set(errorMessage(error, 'Unable to delete this movie. Try again.')),
      });
  }
}
