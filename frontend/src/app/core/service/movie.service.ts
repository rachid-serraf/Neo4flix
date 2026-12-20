import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map, shareReplay } from 'rxjs';
import { API_BASE_URL } from '../api-config';
import { Movie, PageResponse } from '../models/movie';

export interface MovieSearch {
  readonly title?: string;
  readonly genre?: string;
  readonly year?: number;
  readonly page?: number;
  readonly size?: number;
}

export interface MovieWrite {
  readonly title: string;
  readonly releaseYear: number;
  readonly genres: readonly string[];
  readonly description: string | null;
  readonly posterUrl: string | null;
  readonly backdropUrl: string | null;
  readonly imdbId: string | null;
  readonly tmdbId: number | null;
  readonly releaseDate: string | null;
  readonly runtime: number | null;
  readonly tmdbVoteAverage: number | null;
  readonly tmdbVoteCount: number | null;
  readonly sequelOfIds?: readonly string[];
  readonly prequelOfIds?: readonly string[];
  readonly sameFranchiseIds?: readonly string[];
}

@Injectable({ providedIn: 'root' })
export class MovieService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = inject(API_BASE_URL).replace(/\/+$/, '');
  private genres$?: Observable<string[]>;

  search(query: MovieSearch = {}): Observable<Movie[]> {
    return this.searchPage(query).pipe(map(page => page.items));
  }

  searchPage(query: MovieSearch = {}): Observable<PageResponse<Movie>> {
    let params = new HttpParams();
    if (query.title) params = params.set('title', query.title);
    if (query.genre) params = params.set('genre', query.genre);
    if (query.year !== undefined) params = params.set('year', query.year);
    if (query.page !== undefined) params = params.set('page', query.page);
    if (query.size !== undefined) params = params.set('size', query.size);

    return this.http.get<PageResponse<Movie>>(`${this.baseUrl}/movies`, { params });
  }

  get(id: string): Observable<Movie> {
    return this.http.get<Movie>(`${this.baseUrl}/movies/${encodeURIComponent(id)}`);
  }

  create(movie: MovieWrite): Observable<Movie> {
    return this.http.post<Movie>(`${this.baseUrl}/movies`, movie);
  }

  update(id: string, movie: MovieWrite): Observable<Movie> {
    return this.http.put<Movie>(`${this.baseUrl}/movies/${encodeURIComponent(id)}`, movie);
  }

  delete(id: string): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/movies/${encodeURIComponent(id)}`);
  }

  genres(): Observable<string[]> {
    return (this.genres$ ??= this.http
      .get<string[]>(`${this.baseUrl}/movies/genres`)
      .pipe(shareReplay({ bufferSize: 1, refCount: true })));
  }
}
