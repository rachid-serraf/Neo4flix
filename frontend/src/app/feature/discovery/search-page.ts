import { Component, computed, inject, input } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { errorMessage } from '../../core/http-error';
import { ErrorState } from '../../shared/error-state';
import { MovieCard } from '../catalog/movie-card';
import { CollectionHeading } from '../layout/collection-heading';
import { DiscoveryFilters } from './discovery-filters';
import { MovieService } from '../../core/service/movie.service';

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

  readonly q = input<string>();
  readonly genre = input<string>();
  readonly year = input<string>();
  protected readonly results = rxResource({
    params: () => ({
      title: this.q()?.trim() || undefined,
      genre: this.genre() || undefined,
      year: parseYear(this.year()),
    }),
    stream: ({ params }) => this.api.search({ ...params, size: 24 }),
  });
  protected readonly errorText = computed(() => errorMessage(this.results.error()));
}
