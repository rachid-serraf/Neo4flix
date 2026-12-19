import { Location } from '@angular/common';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { appConfig } from '../app.config';
import { API_BASE_URL } from './api-config';
import { Movie } from './models/movie';

const movies = Array.from({ length: 60 }, (_, id): Movie => ({
  id: String(id), title: `Film ${id}`, releaseYear: 2000, genres: ['Drama'], averageRating: null, ratingCount: 0,
  description: null, posterUrl: null, backdropUrl: null, imdbId: null, tmdbId: null, releaseDate: null,
  runtime: null, tmdbVoteAverage: null, tmdbVoteCount: null,
}));

describe('Returning from movie details', () => {
  let http: HttpTestingController;
  let router: Router;

  beforeEach(() => {
    vi.stubGlobal('IntersectionObserver', undefined);
    TestBed.configureTestingModule({ providers: [
      ...appConfig.providers, provideHttpClientTesting(), { provide: API_BASE_URL, useValue: '/api' },
    ] });
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    router.setUpLocationChangeListener();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    http.verify();
  });

  function flushPage(page: number) {
    http.expectOne(`/api/movies?page=${page}&size=24`).flush({
      page, size: 24, total: movies.length, items: movies.slice(page * 24, (page + 1) * 24),
    });
  }

  async function openMovie(view: HTMLElement, id: number) {
    view.querySelector<HTMLAnchorElement>(`a.cover[href="/movies/${id}"]`)!.click();
    (await vi.waitFor(() => http.expectOne(`/api/movies/${id}`))).flush(movies[id]);
    await vi.waitFor(() => expect(router.url).toBe(`/movies/${id}`));
  }

  it('restores loaded catalog pages on browser Back and continues with the next page', async () => {
    const harness = await RouterTestingHarness.create('/');
    http.expectOne('/api/movies/genres').flush(['Drama']);
    flushPage(0);
    harness.detectChanges();
    const view = harness.routeNativeElement!;
    view.querySelector<HTMLButtonElement>('.catalog-pagination button')!.click();
    flushPage(1);
    harness.detectChanges();
    await openMovie(view, 40);

    TestBed.inject(Location).back();
    await vi.waitFor(() => expect(router.url).toBe('/'));
    harness.detectChanges();
    expect(harness.routeNativeElement).toBe(view);
    expect(view.querySelectorAll('app-movie-card')).toHaveLength(48);
    http.expectNone(request => request.url === '/api/movies');
    view.querySelector<HTMLButtonElement>('.catalog-pagination button')!.click();
    flushPage(2);
    harness.detectChanges();
    expect(view.textContent).toContain('All movies loaded.');
  });

  it('returns to the exact search from the movie link and fetches a new list when filters change', async () => {
    const url = '/search?q=Film&genre=Drama&year=2000';
    const harness = await RouterTestingHarness.create(url);
    http.expectOne('/api/movies/genres').flush(['Drama']);
    http.expectOne('/api/movies?title=Film&genre=Drama&year=2000&page=0&size=24')
      .flush({ page: 0, size: 24, total: movies.length, items: movies.slice(0, 24) });
    await harness.fixture.whenStable();
    harness.detectChanges();
    const view = harness.routeNativeElement!;
    await openMovie(view, 12);
    harness.detectChanges();
    const back = harness.routeNativeElement!.querySelector<HTMLAnchorElement>('a.back')!;
    expect(back.getAttribute('href')).toBe(url);
    expect(back.textContent).toContain('Back to search results');
    back.click();
    await vi.waitFor(() => expect(router.url).toBe(url));
    harness.detectChanges();
    expect(harness.routeNativeElement).toBe(view);
    expect(view.querySelector<HTMLInputElement>('[name="year"]')!.value).toBe('2000');
    http.expectNone(request => request.url === '/api/movies');

    await harness.navigateByUrl('/search?genre=Comedy');
    http.expectOne('/api/movies?genre=Comedy&page=0&size=24')
      .flush({ page: 0, size: 24, total: 0, items: [] });
  });

  it('still returns to the catalog after visiting the movie’s rating editor', async () => {
    const harness = await RouterTestingHarness.create('/');
    http.expectOne('/api/movies/genres').flush([]);
    flushPage(0);
    harness.detectChanges();
    const catalog = harness.routeNativeElement!;
    await openMovie(catalog, 7);
    await harness.navigateByUrl('/movies/7/rate');
    await harness.navigateByUrl('/movies/7');
    harness.routeNativeElement!.querySelector<HTMLAnchorElement>('a.back')!.click();
    await vi.waitFor(() => expect(router.url).toBe('/'));
    expect(harness.routeNativeElement).toBe(catalog);
    http.expectNone(request => request.url === '/api/movies');
  });
});
