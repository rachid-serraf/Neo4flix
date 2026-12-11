import { computed, DestroyRef, inject, linkedSignal, Signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable } from 'rxjs';
import { errorMessage } from './http-error';

export interface LibraryFeedback {
  readonly movieId: string;
  readonly kind: 'pending' | 'success' | 'error';
  readonly text: string;
}

/** Keep a write and its feedback tied to the account (and, in the editor, the movie) that started it. */
export function libraryMutation(scope: Signal<unknown>) {
  const destroyRef = inject(DestroyRef);
  const feedback = linkedSignal({ source: scope, computation: (): LibraryFeedback | null => null });
  const pending = computed(() => feedback()?.kind === 'pending');
  return {
    feedback: feedback.asReadonly(), pending,
    clear: () => { if (!pending()) feedback.set(null); },
    run<T>(movieId: string, request: Observable<T>, onSuccess: (value: T) => string) {
      const owner = scope();
      if (!owner || pending()) return;
      feedback.set({ movieId, kind: 'pending', text: '' });
      request.pipe(takeUntilDestroyed(destroyRef)).subscribe({
        next: value => {
          if (scope() === owner) feedback.set({ movieId, kind: 'success', text: onSuccess(value) });
        },
        error: error => {
          if (scope() === owner) feedback.set({ movieId, kind: 'error', text: errorMessage(error, 'Unable to update your library. Try again.') });
        },
      });
    },
  };
}
