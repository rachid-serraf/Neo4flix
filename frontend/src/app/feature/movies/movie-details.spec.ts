import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../../app.routes';
import { API_BASE_URL } from '../../core/api-config';
import { Movie } from '../../core/models/movie';
import { MovieDetails } from './movie-details';

const movie: Movie = {
  id: '72378', title: '2012', releaseYear: 2009, genres: ['Sci-Fi', 'Drama', 'Thriller', 'Action'],
  averageRating: 2.62, ratingCount: 21, description: 'Jackson Curtis struggles to save his family.',
  posterUrl: 'https://image.tmdb.org/t/p/w500/c2PkTPT5D9zB8SIm5wNlDAANEqM.jpg',
  backdropUrl: 'https://image.tmdb.org/t/p/w1280/4P71rDf6roxVskbvdcbNayVMpXd.jpg',
  imdbId: '1190080', tmdbId: 14161, releaseDate: '2009-10-10', runtime: 158,
  tmdbVoteAverage: 5.903, tmdbVoteCount: 13245,
};

describe('MovieDetails', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(), provideHttpClientTesting(),
        provideRouter(routes, withComponentInputBinding()),
        { provide: API_BASE_URL, useValue: '/api' },
      ],
    });
  });

  async function openMovie(response: Movie): Promise<HTMLElement> {
    const harness = await RouterTestingHarness.create();
    const http = TestBed.inject(HttpTestingController);
    const navigation = harness.navigateByUrl(`/movies/${response.id}`, MovieDetails);
    const request = await vi.waitFor(() => http.expectOne({ method: 'GET', url: `/api/movies/${response.id}` }));
    request.flush(response);
    await navigation;
    http.verify();
    return harness.routeNativeElement!;
  }

  it('renders both rating sources and the artwork and references returned by the API', async () => {
    const view = await openMovie(movie);
    const poster = view.querySelector<HTMLImageElement>('app-movie-poster img');
    expect(poster?.getAttribute('src')).toBe(`${movie.posterUrl}?neo4flix-theme=1`);
    expect(poster?.crossOrigin).toBe('anonymous');
    expect(view.querySelector('.backdrop img')?.getAttribute('src')).toBe(movie.backdropUrl);
    expect(view.querySelector('h1')?.textContent).toBe('2012');
    expect(view.querySelector('.synopsis')?.textContent).toBe(movie.description);
    expect(view.querySelector('time')?.dateTime).toBe('2009-10-10');
    expect(view.querySelector('.facts')?.textContent).toContain('2h 38m');
    expect(view.textContent).toContain('2.62 / 5');
    expect(view.textContent).toContain('21 ratings');
    expect(view.textContent).toContain('5.903 / 10');
    expect(view.textContent).toContain('13,245 votes');
    expect(view.querySelector('a[href="https://www.imdb.com/title/tt1190080/"]')).not.toBeNull();
    expect(view.querySelector('a[href="https://www.themoviedb.org/movie/14161"]')).not.toBeNull();
  });

  it('uses the known year and backdrop when the exact date and poster are missing', async () => {
    const view = await openMovie({ ...movie, releaseDate: null, posterUrl: null, averageRating: null, ratingCount: 0 });
    expect(view.querySelector('time')?.textContent).toBe('2009');
    expect(view.querySelector('app-movie-poster img')?.getAttribute('src')).toBe(`${movie.backdropUrl}?neo4flix-theme=1`);
    expect(view.textContent).toContain('Not rated yet');
    expect(view.textContent).toContain('0 ratings');
    expect(view.textContent).toContain('5.903 / 10');
  });
});
