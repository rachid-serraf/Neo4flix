import { DatePipe } from '@angular/common';
import { Component, computed, inject, linkedSignal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { errorMessage } from '../../core/http-error';
import { libraryMutation } from '../../core/library-mutation';
import { MovieRating } from '../../core/models/library';
import { AuthService } from '../../core/service/auth.service';
import { RatingService } from '../../core/service/rating.service';
import { ErrorState } from '../../shared/error-state';
import { LibraryFeedback } from '../../shared/library-feedback';
import { LibrarySignIn } from '../../shared/library-sign-in';
import { CollectionHeading } from '../layout/collection-heading';
import { LibraryRow } from '../layout/library-row';

@Component({
  selector: 'app-my-ratings', imports: [CollectionHeading, DatePipe, ErrorState, LibraryFeedback, LibraryRow, LibrarySignIn, RouterLink],
  templateUrl: './my-ratings.html',
})
export class MyRatings {
  protected readonly auth = inject(AuthService);
  private readonly ratings = inject(RatingService);
  protected readonly page = linkedSignal({ source: this.auth.token, computation: () => 0 });
  protected readonly history = rxResource({
    params: () => this.auth.token() ? { token: this.auth.token(), page: this.page() } : undefined,
    stream: ({ params }) => this.ratings.history(params.page, 20),
  });
  protected readonly loadError = computed(() => errorMessage(this.history.error(), 'Unable to load your ratings.'));
  protected readonly change = libraryMutation(this.auth.token);

  protected remove(rating: MovieRating): void {
    if (!this.history.hasValue()) return;
    const current = this.history.value();
    this.change.run(rating.movieId, this.ratings.remove(rating.movieId), () => {
      if (current.items.length === 1 && current.page > 0) this.page.set(current.page - 1);
      else this.history.reload();
      return `Your rating for ${rating.title} was removed.`;
    });
  }
}
