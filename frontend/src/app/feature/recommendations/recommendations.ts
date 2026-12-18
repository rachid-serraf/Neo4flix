import {
  afterRenderEffect, Component, computed, DestroyRef, effect, ElementRef, inject, signal, viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { errorMessage } from '../../core/http-error';
import { Movie } from '../../core/models/movie';
import { Recommendation, toMovie } from '../../core/models/recommendation';
import { AuthService } from '../../core/service/auth.service';
import { RECOMMENDATION_PAGE_SIZE, RecommendationService } from '../../core/service/recommendation.service';
import { ErrorState } from '../../shared/error-state';
import { LibrarySignIn } from '../../shared/library-sign-in';
import { MovieCard } from '../catalog/movie-card';
import { CollectionHeading } from '../layout/collection-heading';

@Component({
  selector: 'app-recommendations',
  imports: [CollectionHeading, ErrorState, LibrarySignIn, MovieCard, RouterLink],
  templateUrl: './recommendations.html',
})
export class Recommendations {
  protected readonly auth = inject(AuthService);
  protected readonly feed = inject(RecommendationService).feed;
  private readonly api = inject(RecommendationService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly loadMoreTrigger = viewChild<ElementRef<HTMLButtonElement>>('loadMoreTrigger');
  private readonly loadedIds = new Set<string>();
  private readonly initialised = signal(false);

  // The first recommendation is featured on the home page; this page shows the rest.
  protected readonly picked = computed(() => this.feed.hasValue() ? this.feed.value().items.slice(1) : []);
  protected readonly extra = signal<Recommendation[]>([]);
  protected readonly movies = computed<Movie[]>(() => [...this.picked(), ...this.extra()].map(toMovie));
  protected readonly total = computed(() => this.feed.hasValue() ? this.feed.value().total : 0);
  protected readonly loadingMore = signal(false);
  protected readonly moreError = signal<string | null>(null);
  private readonly nextPage = signal<number | null>(null);
  protected readonly hasMore = computed(() => this.nextPage() !== null);
  protected readonly loadError = computed(() => errorMessage(this.feed.error(), 'Unable to load your recommendations.'));

  constructor() {
    effect(() => {
      if (!this.feed.hasValue() || this.initialised()) return;
      const page = this.feed.value();
      page.items.forEach(item => this.loadedIds.add(item.movieId));
      this.initialised.set(true);
      const next = page.page + 1;
      this.nextPage.set(page.items.length > 0 && next * page.size < page.total ? next : null);
    });

    afterRenderEffect(onCleanup => {
      const trigger = this.loadMoreTrigger()?.nativeElement;
      if (!trigger || this.loadingMore() || typeof IntersectionObserver === 'undefined') return;

      const observer = new IntersectionObserver(entries => {
        if (this.moreError() === null && entries.some(entry => entry.isIntersecting)) this.loadMore();
      }, { rootMargin: '0px 0px 320px 0px' });
      observer.observe(trigger);
      onCleanup(() => observer.disconnect());
    });
  }

  protected loadMore(): void {
    const page = this.nextPage();
    if (page === null || this.loadingMore() || this.destroyRef.destroyed) return;

    this.loadingMore.set(true);
    this.moreError.set(null);
    this.api.page(page, RECOMMENDATION_PAGE_SIZE)
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.loadingMore.set(false)))
      .subscribe({
        next: result => {
          const added = result.items.filter(item => {
            if (this.loadedIds.has(item.movieId)) return false;
            this.loadedIds.add(item.movieId);
            return true;
          });
          this.extra.update(items => [...items, ...added]);
          const next = result.page + 1;
          this.nextPage.set(result.items.length > 0 && next * result.size < result.total ? next : null);
        },
        error: error => this.moreError.set(errorMessage(error, 'Unable to load more recommendations.')),
      });
  }

  protected retry(): void {
    this.extra.set([]);
    this.loadedIds.clear();
    this.nextPage.set(null);
    this.moreError.set(null);
    this.initialised.set(false);
    this.feed.reload();
  }
}
