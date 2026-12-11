import { Component, inject, input } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { catchError, of } from 'rxjs';
import { MovieService } from '../../core/service/movie.service';

@Component({
  selector: 'app-discovery-filters', templateUrl: './discovery-filters.html',
  styles: `form { display: grid; gap: 14px; padding: clamp(16px, 2.4vw, 28px); background: var(--surface-low); border: 1px solid var(--hairline); border-radius: var(--r-md); }
    .fields { display: grid; grid-template-columns: repeat(auto-fit,minmax(min(100%, 155px),1fr)); gap: 12px; }
    .field.query { grid-column: 1/-1; } .tools { display: flex; justify-content: space-between; align-items: center; gap: 12px; }
    h2 { display: inline-flex; align-items: center; gap: 8px; font-size: 18px; } h2 .icon { color: var(--accent); }
    button[type=reset] { cursor: pointer; color: var(--accent); font-size: 13px; }`,
})
export class DiscoveryFilters {
  private readonly api = inject(MovieService);
  private readonly router = inject(Router);

  readonly withQuery = input(false);
  readonly query = input('');
  readonly genre = input('');
  readonly year = input('');
  protected readonly genres = toSignal(this.api.genres().pipe(catchError(() => of([]))), {
    initialValue: [],
  });

  protected submit(event: Event): void {
    event.preventDefault();
    const data = new FormData(event.target as HTMLFormElement);
    const params: Record<string, string> = {};
    const query = String(data.get('query') ?? '').trim();
    const genre = String(data.get('genre') ?? '').trim();
    const year = String(data.get('year') ?? '').trim();
    if (query) params['q'] = query;
    if (genre) params['genre'] = genre;
    if (year) params['year'] = year;
    void this.router.navigate(['/search'], { queryParams: params });
  }
}
