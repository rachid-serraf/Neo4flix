import { HttpClient } from '@angular/common/http';
import { computed, Injectable, inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { catchError } from 'rxjs';
import { API_BASE_URL } from '../api-config';
import { absentOn404 } from '../http-error';
import { libraryMutation } from '../library-mutation';
import { WatchlistEntry } from '../models/library';
import { AuthService } from './auth.service';

@Injectable({ providedIn: 'root' })
export class WatchlistService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly url = `${inject(API_BASE_URL).replace(/\/+$/, '')}/watchlist`;

  readonly entries = rxResource({
    params: () => this.auth.token() ?? undefined,
    stream: () => this.http.get<WatchlistEntry[]>(this.url),
  });
  readonly savedIds = computed(() => new Set(this.entries.hasValue() ? this.entries.value().map(entry => entry.movieId) : []));
  readonly change = libraryMutation(this.auth.token);

  add(movieId: string, title: string): void {
    if (!this.entries.hasValue() || this.savedIds().has(movieId)) return;
    this.change.run(movieId, this.http.post<WatchlistEntry>(`${this.url}/${encodeURIComponent(movieId)}`, null), entry => {
      this.entries.update(list => [entry, ...(list ?? []).filter(item => item.movieId !== movieId)]);
      return `${title} added to your watchlist.`;
    });
  }

  remove(movieId: string, title: string): void {
    if (!this.savedIds().has(movieId)) return;
    const request = this.http.delete<void>(`${this.url}/${encodeURIComponent(movieId)}`).pipe(catchError(absentOn404));
    this.change.run(movieId, request, () => {
      this.entries.update(list => list?.filter(item => item.movieId !== movieId));
      return `${title} removed from your watchlist.`;
    });
  }
}
