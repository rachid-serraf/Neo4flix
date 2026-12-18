import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { appConfig } from '../app.config';
import { API_BASE_URL } from './api-config';
import { Recommendation } from './models/recommendation';

const tokenKey = 'neo4flix.token';

function recommendation(movieId: string, title: string): Recommendation {
  return {
    movieId, title, year: 2000, genres: ['Drama'], score: 1, posterUrl: null, backdropUrl: null,
    description: null, releaseDate: null, runtime: null, averageRating: null, ratingCount: 1,
    imdbId: null, tmdbId: null, tmdbVoteAverage: null, tmdbVoteCount: null,
  };
}

describe('Recommendation feed', () => {
  let http: HttpTestingController;
  let router: Router;

  beforeEach(() => {
    localStorage.setItem(tokenKey, 'test-token');
    vi.stubGlobal('IntersectionObserver', undefined);
    TestBed.configureTestingModule({ providers: [
      ...appConfig.providers, provideHttpClientTesting(), { provide: API_BASE_URL, useValue: '/api' },
    ] });
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
  });

  afterEach(() => {
    localStorage.removeItem(tokenKey);
    vi.unstubAllGlobals();
    http.verify();
  });

  it('fetches the first page once and shares it between Home and Recommendations', async () => {
    const harness = await RouterTestingHarness.create('/');
    harness.detectChanges();
    http.expectOne('/api/movies/genres').flush(['Drama']);
    http.expectOne('/api/movies?page=0&size=24').flush({ page: 0, size: 24, total: 0, items: [] });

    const feed = await vi.waitFor(() => http.expectOne('/api/recommendations?page=0&size=24'));
    feed.flush({ page: 0, size: 24, total: 2,
      items: [recommendation('a', 'Top Pick'), recommendation('b', 'Second Pick')] });
    harness.detectChanges();
    expect(harness.routeNativeElement!.textContent).toContain('Top Pick');

    await router.navigateByUrl('/recommendations');
    harness.detectChanges();
    http.expectNone('/api/recommendations?page=0&size=24');
    const view = harness.routeNativeElement!;
    expect(view.textContent).toContain('Second Pick');
    expect(view.querySelectorAll('app-movie-card').length).toBe(1);
  });
});
