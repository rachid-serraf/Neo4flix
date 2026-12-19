import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { API_BASE_URL } from '../../core/api-config';
import { Movie, PageResponse } from '../../core/models/movie';
import { SearchPage } from './search-page';

class SearchObserver {
  static latest: SearchObserver;
  readonly observe = vi.fn();
  readonly disconnect = vi.fn();

  constructor(private readonly callback: (entries: { isIntersecting: boolean }[]) => void) {
    SearchObserver.latest = this;
  }

  notify(): void {
    this.callback([{ isIntersecting: true }]);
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

describe('SearchPage', () => {
  let fixture: ComponentFixture<SearchPage>;
  let element: HTMLElement;
  let http: HttpTestingController;

  beforeEach(() => {
    vi.stubGlobal('IntersectionObserver', SearchObserver);
    TestBed.configureTestingModule({
      imports: [SearchPage],
      providers: [
        provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
        { provide: API_BASE_URL, useValue: '/api' },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(SearchPage);
    element = fixture.nativeElement;
    fixture.componentRef.setInput('q', 'alien');
    fixture.detectChanges();
    http.expectOne('/api/movies/genres').flush(['Drama']);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    http.verify();
  });

  it('sends the keyword query and appends pages while scrolling', () => {
    http.expectOne('/api/movies?title=alien&page=0&size=24').flush(moviePage(0, 25));
    fixture.detectChanges();
    expect(element.querySelectorAll('app-movie-card')).toHaveLength(24);
    expect(element.textContent).toContain('Showing 24 of 25 titles');

    SearchObserver.latest.notify();
    http.expectOne('/api/movies?title=alien&page=1&size=24').flush(moviePage(1, 25));
    fixture.detectChanges();
    expect(element.querySelectorAll('app-movie-card')).toHaveLength(25);
    expect(element.textContent).toContain('All matching movies loaded.');
  });

  it('cancels the previous request and starts from page zero when filters change', () => {
    const first = http.expectOne('/api/movies?title=alien&page=0&size=24');
    fixture.componentRef.setInput('q', 'ocean');
    fixture.detectChanges();
    expect(first.cancelled).toBe(true);

    http.expectOne('/api/movies?title=ocean&page=0&size=24').flush(moviePage(0, 1));
    fixture.detectChanges();
    expect(element.querySelectorAll('app-movie-card')).toHaveLength(1);
  });
});
