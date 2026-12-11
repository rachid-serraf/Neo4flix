import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { App } from './app';
import { routes } from './app.routes';
import { API_BASE_URL } from './core/api-config';
import { Movie } from './core/models/movie';

const movie: Movie = {
  id: '41', title: 'First catalog movie', releaseYear: 2021, genres: ['Drama'],
  averageRating: 4, ratingCount: 20, description: null, posterUrl: null, backdropUrl: null,
  imdbId: null, tmdbId: null, releaseDate: null, runtime: 114, tmdbVoteAverage: null, tmdbVoteCount: null,
};

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideHttpClient(), provideHttpClientTesting(), provideRouter(routes, withComponentInputBinding()),
        { provide: API_BASE_URL, useValue: '/api' },
      ],
    }).compileComponents();
  });

  it('loads the rating page movie from the API and shows that personal ratings are unavailable', async () => {
    const harness = await RouterTestingHarness.create();
    const http = TestBed.inject(HttpTestingController);
    const navigation = harness.navigateByUrl(`/movies/${movie.id}/rate`);
    const request = await vi.waitFor(() => http.expectOne(`/api/movies/${movie.id}`));
    request.flush(movie);
    await navigation;

    expect(harness.routeNativeElement?.querySelector('h1')?.textContent).toBe(`Rate ${movie.title}`);
    expect(harness.routeNativeElement?.textContent).toContain('Submitting personal ratings isn’t available yet.');
    http.verify();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    expect(app).toBeTruthy();
  });

  it('features the first movie from the same API page used by the catalog', async () => {
    const harness = await RouterTestingHarness.create('/');
    const view = harness.routeNativeElement!;
    expect(view.querySelector('h1')?.textContent).toBe('Discover movies');
    expect(view.querySelector('app-featured-movie a')).toBeNull();

    const http = TestBed.inject(HttpTestingController);
    http.expectOne('/api/movies/genres').flush(['Drama']);
    http.expectOne('/api/movies?page=0&size=24').flush({
      items: [movie, { ...movie, id: '42', title: 'Second catalog movie' }], page: 0, size: 24, total: 2,
    });
    harness.detectChanges();

    expect(view.querySelector('h1')?.textContent).toBe(movie.title);
    expect(view.querySelector('app-featured-movie a')?.getAttribute('href')).toBe(`/movies/${movie.id}`);
    expect(view.querySelector('app-movie-card h3')?.textContent).toBe(movie.title);
    http.verify();
  });
});
