import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { API_BASE_URL } from '../../core/api-config';
import { authInterceptor } from '../../core/auth.interceptor';
import { Movie } from '../../core/models/movie';
import { AuthService } from '../../core/service/auth.service';
import { MovieDetails } from '../movies/movie-details';
import { Watchlist } from '../watchlist/watchlist';
import { MyRatings } from './my-ratings';
import { RatingEditor } from './rating-editor';

const film: Movie = {
  id: '42', title: 'Library film', releaseYear: null, genres: [], averageRating: 4, ratingCount: 3,
  description: null, posterUrl: null, backdropUrl: null, imdbId: null, tmdbId: null, releaseDate: null,
  runtime: null, tmdbVoteAverage: null, tmdbVoteCount: null,
};
const entry = { movieId: film.id, title: film.title, posterUrl: null };
const date = '2026-12-01T12:00:00Z';

function button(view: HTMLElement, text: string): HTMLButtonElement {
  return Array.from(view.querySelectorAll('button')).find(b => b.textContent.trim() === text)!;
}

describe('Personal movie library', () => {
  let http: HttpTestingController;
  beforeEach(() => {
    localStorage.setItem('neo4flix.token', 'library-session');
    TestBed.configureTestingModule({ providers: [
      provideHttpClient(withInterceptors([authInterceptor])), provideHttpClientTesting(), provideRouter([]),
      { provide: API_BASE_URL, useValue: '/api' },
    ] });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => {
    localStorage.removeItem('neo4flix.token');
    http.verify();
  });

  it('only treats a missing rating as unrated, preserves a failed edit, and removes the saved score', async () => {
    const fixture = TestBed.createComponent(RatingEditor);
    fixture.componentRef.setInput('movie', film);
    fixture.detectChanges();
    const view: HTMLElement = fixture.nativeElement;
    const lookup = await vi.waitFor(() => http.expectOne('/api/ratings/me/42'));
    expect(lookup.request.headers.get('Authorization')).toBe('Bearer library-session');
    lookup.flush(null, { status: 503, statusText: 'Unavailable' });
    await fixture.whenStable();
    expect(view.querySelector('form')).toBeNull();
    button(view, 'Try again').click();
    (await vi.waitFor(() => http.expectOne('/api/ratings/me/42'))).flush(null, { status: 404, statusText: 'Not Found' });
    await fixture.whenStable();
    expect(view.querySelector('input:checked')).toBeNull();

    view.querySelector<HTMLInputElement>('input[value="4.5"]')!.click();
    button(view, 'Save rating').click();
    const create = http.expectOne({ method: 'POST', url: '/api/ratings' });
    expect(create.request.body).toEqual({ movieId: '42', value: 4.5 });
    create.flush({ ...entry, value: 4.5, timestamp: date });
    await fixture.whenStable();
    view.querySelector<HTMLInputElement>('input[value="5"]')!.click();
    button(view, 'Save rating').click();
    const update = http.expectOne({ method: 'PUT', url: '/api/ratings/42' });
    expect(update.request.body).toEqual({ value: 5 });
    update.error(new ProgressEvent('error'));
    await fixture.whenStable();
    expect(view.querySelector<HTMLInputElement>('input:checked')?.value).toBe('5');
    expect(view.querySelector('[role="alert"]')?.textContent).toContain('Check your connection');
    button(view, 'Remove rating').click();
    http.expectOne({ method: 'DELETE', url: '/api/ratings/42' }).flush(null, { status: 204, statusText: 'No Content' });
    await fixture.whenStable();
    expect(view.querySelector('input:checked')).toBeNull();
    expect(view.textContent).toContain('Your rating was removed.');
  });

  it('uses the live summary, shares watchlist membership across views, and drops it on logout', async () => {
    const details = TestBed.createComponent(MovieDetails);
    details.componentRef.setInput('movie', film);
    details.detectChanges();
    (await vi.waitFor(() => http.expectOne('/api/watchlist'))).flush([]);
    http.expectOne('/api/ratings/movie/42/summary').flush({ movieId: '42', averageRating: null, ratingCount: 0 });
    await details.whenStable();
    expect(details.nativeElement.textContent).toContain('Not rated yet');
    button(details.nativeElement, 'Add to watchlist').click();
    http.expectOne({ method: 'POST', url: '/api/watchlist/42' }).flush({ ...entry, addedAt: date });
    await details.whenStable();
    expect(button(details.nativeElement, 'Remove from watchlist')).toBeDefined();
    const list = TestBed.createComponent(Watchlist);
    list.detectChanges();
    expect(list.nativeElement.querySelector('li strong')?.textContent).toBe(film.title);
    button(list.nativeElement, 'Remove').click();
    const remove = http.expectOne({ method: 'DELETE', url: '/api/watchlist/42' });
    TestBed.inject(AuthService).logout();
    remove.flush(null, { status: 204, statusText: 'No Content' });
    await list.whenStable();
    expect(list.nativeElement.textContent).toContain('Log in to see your watchlist');
    expect(list.nativeElement.textContent).not.toContain(film.title);
  });

  it('moves back one page after deleting the last rating on the final page', async () => {
    const fixture = TestBed.createComponent(MyRatings);
    fixture.detectChanges();
    const view: HTMLElement = fixture.nativeElement;
    const items = Array.from({ length: 20 }, (_, i) => ({ ...entry, movieId: String(i), value: 3, timestamp: date }));
    const firstPage = '/api/ratings/me?page=0&size=20';
    (await vi.waitFor(() => http.expectOne(firstPage))).flush({ items, total: 21, page: 0, size: 20 });
    await fixture.whenStable();
    button(view, 'Next').click();
    (await vi.waitFor(() => http.expectOne('/api/ratings/me?page=1&size=20'))).flush({
      items: [{ ...entry, value: 4.5, timestamp: date }], total: 21, page: 1, size: 20,
    });
    await fixture.whenStable();
    expect(view.querySelector('li a[href="/movies/42/rate"]')).not.toBeNull();
    button(view, 'Remove').click();
    http.expectOne({ method: 'DELETE', url: '/api/ratings/42' }).flush(null, { status: 204, statusText: 'No Content' });
    (await vi.waitFor(() => http.expectOne(firstPage))).flush({ items, total: 20, page: 0, size: 20 });
    await fixture.whenStable();
    expect(view.querySelectorAll('li')).toHaveLength(20);
    expect(view.querySelector('[aria-label="Rating history pages"]')).toBeNull();
  });
});
