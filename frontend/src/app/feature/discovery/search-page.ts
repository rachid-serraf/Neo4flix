import {
  afterRenderEffect, Component, computed, DestroyRef, effect, ElementRef, inject, input, signal, viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subscription, finalize } from 'rxjs';
import { errorMessage } from '../../core/http-error';
import { Movie } from '../../core/models/movie';
import { ErrorState } from '../../shared/error-state';
import { MovieCard } from '../catalog/movie-card';
import { CollectionHeading } from '../layout/collection-heading';
import { DiscoveryFilters } from './discovery-filters';
import { MovieService, MovieSearch } from '../../core/service/movie.service';

const PAGE_SIZE = 24;

function parseYear(value: string | undefined): number | undefined {
  const year = Number(value);
  return Number.isInteger(year) && year > 0 ? year : undefined;
}

@Component({
  selector: 'app-search-page', imports: [MovieCard, CollectionHeading, DiscoveryFilters, ErrorState],
  templateUrl: './search-page.html',
})
export class SearchPage {
  private readonly api = inject(MovieService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly loadMoreTrigger = viewChild<ElementRef<HTMLButtonElement>>('loadMoreTrigger');
  private readonly loadedIds = new Set<string>();
  private readonly nextPage = signal<number | null>(null);
  private readonly filters = computed<MovieSearch>(() => ({
    title: this.q()?.trim() || undefined,
    genre: this.genre() || undefined,
    year: parseYear(this.year()),
  }));

  private activeFilters: MovieSearch = {};
  private activeKey = '';
  private requestVersion = 0;
  private request?: Subscription;

  readonly q = input<string>();
  readonly genre = input<string>();
  readonly year = input<string>();
  protected readonly movies = signal<Movie[]>([]);
  protected readonly total = signal(0);
  protected readonly isLoading = signal(false);
  protected readonly hasMore = computed(() => this.nextPage() !== null);
  protected readonly errorText = signal<string | null>(null);

  constructor() {
    effect(() => {
      const filters = this.filters();
      const key = JSON.stringify(filters);
      if (key === this.activeKey) return;
      this.activeKey = key;
      this.activeFilters = filters;
      this.start();
    });

    afterRenderEffect(onCleanup => {
      const trigger = this.loadMoreTrigger()?.nativeElement;
      if (!trigger || this.isLoading() || typeof IntersectionObserver === 'undefined') return;

      const observer = new IntersectionObserver(entries => {
        if (this.errorText() === null && entries.some(entry => entry.isIntersecting)) this.loadMore();
      }, { rootMargin: '0px 0px 320px 0px' });
      observer.observe(trigger);
      onCleanup(() => observer.disconnect());
    });
  }

  protected loadMore(): void {
    const page = this.nextPage();
    if (page === null || this.isLoading() || this.destroyRef.destroyed) return;
    this.fetchPage(page);
  }

  private start(): void {
    this.requestVersion++;
    this.request?.unsubscribe();
    this.request = undefined;
    this.movies.set([]);
    this.total.set(0);
    this.isLoading.set(false);
    this.errorText.set(null);
    this.loadedIds.clear();
    this.nextPage.set(0);
    this.fetchPage(0);
  }

  private fetchPage(page: number): void {
    const version = this.requestVersion;
    this.isLoading.set(true);
    this.errorText.set(null);
    this.request = this.api.searchPage({ ...this.activeFilters, page, size: PAGE_SIZE })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          if (version !== this.requestVersion) return;
          this.isLoading.set(false);
          this.request = undefined;
        }),
      )
      .subscribe({
        next: result => {
          if (version !== this.requestVersion) return;
          const added = result.items.filter(movie => {
            if (this.loadedIds.has(movie.id)) return false;
            this.loadedIds.add(movie.id);
            return true;
          });
          this.movies.update(movies => [...movies, ...added]);
          this.total.set(result.total);
          const next = result.page + 1;
          this.nextPage.set(result.items.length > 0 && next * result.size < result.total ? next : null);
        },
        error: error => {
          if (version !== this.requestVersion) return;
          this.errorText.set(errorMessage(error));
        },
      });
  }
}
