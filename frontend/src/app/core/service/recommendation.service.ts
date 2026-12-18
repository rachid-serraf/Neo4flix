import { HttpClient } from '@angular/common/http';
import { computed, inject, Injectable } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { Observable } from 'rxjs';
import { API_BASE_URL } from '../api-config';
import { Movie } from '../models/movie';
import { RecommendationPage, toMovie } from '../models/recommendation';
import { AuthService } from './auth.service';

export const RECOMMENDATION_PAGE_SIZE = 24;

@Injectable({ providedIn: 'root' })
export class RecommendationService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly url = `${inject(API_BASE_URL).replace(/\/+$/, '')}/recommendations`;

  // One shared first page: Home features its first movie, the Recommendations page shows the rest.
  readonly feed = rxResource({
    params: () => this.auth.token() ?? undefined,
    stream: () => this.http.get<RecommendationPage>(this.url, {
      params: { page: 0, size: RECOMMENDATION_PAGE_SIZE },
    }),
  });

  readonly featured = computed<Movie | null>(() => {
    const items = this.feed.hasValue() ? this.feed.value().items : [];
    return items[0] ? toMovie(items[0]) : null;
  });

  page(page: number, size = RECOMMENDATION_PAGE_SIZE): Observable<RecommendationPage> {
    return this.http.get<RecommendationPage>(this.url, { params: { page, size } });
  }
}
