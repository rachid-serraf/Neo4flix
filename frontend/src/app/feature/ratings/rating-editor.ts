import { Component, computed, inject, input, linkedSignal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { errorMessage } from '../../core/http-error';
import { libraryMutation } from '../../core/library-mutation';
import { Movie } from '../../core/models/movie';
import { AuthService } from '../../core/service/auth.service';
import { RatingService } from '../../core/service/rating.service';
import { ErrorState } from '../../shared/error-state';
import { LibraryFeedback } from '../../shared/library-feedback';
import { LibrarySignIn } from '../../shared/library-sign-in';
import { FilmLayout } from '../layout/film-layout';
import { StarPicker } from './star-picker';

@Component({
  selector: 'app-rating-editor', imports: [ErrorState, FilmLayout, LibraryFeedback, LibrarySignIn, RouterLink, StarPicker],
  templateUrl: './rating-editor.html',
})
export class RatingEditor {
  readonly movie = input.required<Movie>();
  protected readonly auth = inject(AuthService);
  private readonly ratings = inject(RatingService);
  private readonly scope = computed(() => {
    const token = this.auth.token();
    return token ? { token, id: this.movie().id } : undefined;
  });
  protected readonly existing = rxResource({ params: this.scope, stream: ({ params }) => this.ratings.mine(params.id) });
  protected readonly draft = linkedSignal(() => this.existing.hasValue() ? this.existing.value()?.value ?? null : null);
  protected readonly change = libraryMutation(this.scope);
  protected readonly loadError = computed(() => errorMessage(this.existing.error(), 'Unable to load your rating.'));

  protected save(event: Event): void {
    event.preventDefault();
    const id = this.movie().id;
    const value = this.draft();
    if (value === null || !this.existing.hasValue()) return;
    const request = this.existing.value() ? this.ratings.update(id, value) : this.ratings.rate(id, value);
    this.change.run(id, request, rating => {
      this.existing.set(rating);
      return `Rating saved: ${rating.value} out of 5 stars.`;
    });
  }

  protected remove(): void {
    const id = this.movie().id;
    this.change.run(id, this.ratings.remove(id), () => {
      this.existing.set(null);
      return 'Your rating was removed.';
    });
  }
}
