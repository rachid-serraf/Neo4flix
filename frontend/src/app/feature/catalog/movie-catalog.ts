import {
  afterRenderEffect, Component, computed, DestroyRef, ElementRef, inject, OnInit, output, signal, viewChild,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, finalize, of } from 'rxjs';
import { errorMessage } from '../../core/http-error';
import { Movie } from '../../core/models/movie';
import { ErrorState } from '../../shared/error-state';
import { MovieCard } from './movie-card';
import { MovieService } from '../../core/service/movie.service';

const PAGE_SIZE = 24;

@Component({
  selector: 'app-movie-catalog',
  imports: [MovieCard, RouterLink, ErrorState],
  templateUrl: './movie-catalog.html',
  styleUrl: './movie-catalog.scss',
})
export class MovieCatalog implements OnInit {
  private readonly api = inject(MovieService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly loadMoreTrigger = viewChild<ElementRef<HTMLButtonElement>>('loadMoreTrigger');
  private readonly loadedIds = new Set<string>();
  private readonly nextPage = signal<number | null>(0);

  readonly firstMovie = output<Movie>();
  protected readonly movies = signal<Movie[]>([]);
  protected readonly total = signal(0);
  protected readonly isLoading = signal(false);
  protected readonly hasMore = computed(() => this.nextPage() !== null);
  protected readonly errorText = signal<string | null>(null);
  protected readonly genres = toSignal(this.api.genres().pipe(catchError(() => of([]))), {
    initialValue: [],
  });

  constructor() {
    afterRenderEffect(onCleanup => {
      const trigger = this.loadMoreTrigger()?.nativeElement;
      if (!trigger || this.isLoading() || typeof IntersectionObserver === 'undefined') return;

      // Observe again after each load, even if the new end is already within view.
      const observer = new IntersectionObserver(entries => {
        if (this.errorText() === null && entries.some(entry => entry.isIntersecting)) this.loadMore();
      }, { rootMargin: '0px 0px 320px 0px' });
      observer.observe(trigger);
      onCleanup(() => observer.disconnect());
    });
  }

  ngOnInit(): void {
    this.loadMore();
  }

  protected loadMore(): void {
    const page = this.nextPage();
    if (page === null || this.isLoading() || this.destroyRef.destroyed) return;

    this.isLoading.set(true);
    this.errorText.set(null);
    this.api.searchPage({ page, size: PAGE_SIZE })
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.isLoading.set(false)))
      .subscribe({
        next: result => {
          const added = result.items.filter(movie => {
            if (this.loadedIds.has(movie.id)) return false;
            this.loadedIds.add(movie.id);
            return true;
          });
          this.movies.update(movies => [...movies, ...added]);
          this.total.set(result.total);
          const next = result.page + 1;
          this.nextPage.set(result.items.length > 0 && next * result.size < result.total ? next : null);
          if (page === 0 && result.items[0]) this.firstMovie.emit(result.items[0]);
        },
        error: error => this.errorText.set(errorMessage(error)),
      });
  }
}
