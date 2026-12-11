import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { catchError } from 'rxjs';
import { API_BASE_URL } from '../api-config';
import { absentOn404 } from '../http-error';
import { MovieRating, RatingSummary } from '../models/library';
import { PageResponse } from '../models/movie';

@Injectable({ providedIn: 'root' })
export class RatingService {
  private readonly http = inject(HttpClient);
  private readonly url = `${inject(API_BASE_URL).replace(/\/+$/, '')}/ratings`;

  history(page: number, size: number) {
    return this.http.get<PageResponse<MovieRating>>(`${this.url}/me`, { params: { page, size } });
  }

  mine(movieId: string) {
    return this.http.get<MovieRating>(`${this.url}/me/${encodeURIComponent(movieId)}`).pipe(catchError(absentOn404));
  }

  summary(movieId: string) {
    return this.http.get<RatingSummary>(`${this.url}/movie/${encodeURIComponent(movieId)}/summary`);
  }

  rate(movieId: string, value: number) {
    return this.http.post<MovieRating>(this.url, { movieId, value });
  }

  update(movieId: string, value: number) {
    return this.http.put<MovieRating>(`${this.url}/${encodeURIComponent(movieId)}`, { value });
  }

  remove(movieId: string) {
    return this.http.delete<void>(`${this.url}/${encodeURIComponent(movieId)}`).pipe(catchError(absentOn404));
  }
}
