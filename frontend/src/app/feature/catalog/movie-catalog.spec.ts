import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { API_BASE_URL } from '../../core/api-config';
import { Movie, PageResponse } from '../../core/models/movie';
import { MovieCatalog } from './movie-catalog';

class CatalogObserver {
  static latest: CatalogObserver;
  readonly observe = vi.fn();
  readonly disconnect = vi.fn();

  constructor(private readonly callback: (entries: { isIntersecting: boolean }[]) => void) {
    CatalogObserver.latest = this;
  }

  notify(isIntersecting = true): void {
    this.callback([{ isIntersecting }]);
  }
}

function moviePage(page: number, total: number): PageResponse<Movie> {
  const size = 24;
  const offset = page * size;
  const items = Array.from({ length: Math.min(size, total - offset) }, (_, index): Movie => ({
    id: String(offset + index), title: `Movie ${offset + index}`, releaseYear: 2024, genres: ['Drama'],
    averageRating: null, ratingCount: 0, description: null, posterUrl: null, backdropUrl: null,
    imdbId: null, tmdbId: null, releaseDate: null, runtime: null, tmdbVoteAverage: null, tmdbVoteCount: null,
  }));
  return { items, page, size, total };
}

describe('MovieCatalog', () => {
  let fixture: ComponentFixture<MovieCatalog>;
  let element: HTMLElement;
  let http: HttpTestingController;

  const expectPage = (page: number) => http.expectOne({ method: 'GET', url: `/api/movies?page=${page}&size=24` });
  const cards = () => element.querySelectorAll('app-movie-card');
  const loadButton = () => element.querySelector<HTMLButtonElement>('.catalog-pagination button');

  beforeEach(() => {
    vi.stubGlobal('IntersectionObserver', CatalogObserver);
    TestBed.configureTestingModule({
      imports: [MovieCatalog],
      providers: [
        provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
        { provide: API_BASE_URL, useValue: '/api' },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(MovieCatalog);
    element = fixture.nativeElement;
    fixture.detectChanges();
    http.expectOne('/api/movies/genres').flush(['Drama']);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    http.verify();
  });

  it('appends pages as the end comes into view and stops at the total', () => {
    expectPage(0).flush(moviePage(0, 72));
    fixture.detectChanges();
    expect(cards()).toHaveLength(24);
    const firstCard = cards()[0];
    const observer = CatalogObserver.latest;
    expect(observer.observe).toHaveBeenCalledWith(loadButton());
    observer.notify(false);
    http.expectNone(request => request.url === '/api/movies');

    observer.notify();
    const pending = expectPage(1);
    observer.notify();
    http.expectNone(request => request.url === '/api/movies');
    fixture.detectChanges();
    expect(loadButton()?.disabled).toBe(true);
    expect(observer.disconnect).toHaveBeenCalledOnce();

    pending.flush(moviePage(1, 72));
    fixture.detectChanges();
    expect(cards()).toHaveLength(48);
    expect(cards()[0]).toBe(firstCard);
    expect(CatalogObserver.latest).not.toBe(observer);

    CatalogObserver.latest.notify();
    expectPage(2).flush(moviePage(2, 72));
    fixture.detectChanges();
    expect(cards()).toHaveLength(72);
    expect(element.textContent).toContain('Showing 72 of 72 films.');
    expect(element.textContent).toContain('All movies loaded.');
    expect(loadButton()).toBeNull();
    CatalogObserver.latest.notify();
    http.expectNone(request => request.url === '/api/movies');
  });

  it('keeps the loaded cards and retries the same page after a failure', () => {
    expectPage(0).flush(moviePage(0, 25));
    fixture.detectChanges();
    const observer = CatalogObserver.latest;
    observer.notify();
    expectPage(1).flush(null, { status: 503, statusText: 'Service Unavailable' });
    fixture.detectChanges();

    expect(cards()).toHaveLength(24);
    expect(element.querySelector('[role="alert"]')?.textContent).toContain('Unable to load more movies');
    observer.notify();
    http.expectNone(request => request.url === '/api/movies');
    element.querySelector<HTMLButtonElement>('[role="alert"] button')!.click();
    expectPage(1).flush(moviePage(1, 25));
    fixture.detectChanges();
    expect(cards()).toHaveLength(25);
    expect(element.querySelector('[role="alert"]')).toBeNull();
  });

  it('supports manual loading without IntersectionObserver and cancels on navigation away', () => {
    vi.stubGlobal('IntersectionObserver', undefined);
    expectPage(0).flush(moviePage(0, 25));
    fixture.detectChanges();

    loadButton()!.click();
    const pending = expectPage(1);
    fixture.destroy();
    expect(pending.cancelled).toBe(true);
  });
});
