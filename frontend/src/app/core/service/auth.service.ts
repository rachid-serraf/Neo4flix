import { DOCUMENT } from '@angular/common';
import { HttpClient, HttpContext } from '@angular/common/http';
import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, catchError, of, shareReplay, switchMap, tap, throwError } from 'rxjs';
import { API_BASE_URL, LOGIN_TOKEN } from '../api-config';
import { errorMessage } from '../http-error';

const TOKEN_KEY = 'neo4flix.token';

export interface Credentials {
  readonly email: string;
  readonly password: string;
}

export interface RegistrationRequest extends Credentials {
  readonly username: string;
}

export interface UserProfile {
  readonly id: string;
  readonly username: string;
  readonly email: string;
  readonly role: string;
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = inject(API_BASE_URL).replace(/\/+$/, '');
  private readonly document = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);
  private readonly accessToken = signal(this.readToken());
  private readonly profile = signal<UserProfile | null>(null);
  private readonly notice = signal<string | null>(null);
  private profileRequest$: Observable<UserProfile> | null = null;

  readonly token = this.accessToken.asReadonly();
  readonly user = this.profile.asReadonly();
  readonly isAdmin = computed(() => this.profile()?.role === 'ADMIN');
  readonly sessionNotice = this.notice.asReadonly();

  login(credentials: Credentials): Observable<UserProfile> {
    return this.http.post<{ token: string }>(`${this.baseUrl}/users/auth/login`, credentials).pipe(
      switchMap(({ token }) => this.fetchProfile(token).pipe(tap(user => {
        this.setToken(token);
        this.profile.set(user);
        this.notice.set(null);
      }))),
    );
  }

  register(request: RegistrationRequest): Observable<UserProfile> {
    return this.http.post<UserProfile>(`${this.baseUrl}/users/auth/register`, request);
  }

  restore(): void {
    const token = this.token();
    if (!token || this.user()) return;
    this.notice.set(null);
    this.ensureUser().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: user => { if (this.token() === token) this.profile.set(user); },
      error: error => {
        if (this.token() === token) this.notice.set(errorMessage(error, 'Unable to load your account. Try again.'));
      },
    });
  }

  ensureUser(): Observable<UserProfile> {
    const known = this.profile();
    if (known) return of(known);
    if (!this.token()) return throwError(() => new Error('Not signed in'));

    this.profileRequest$ ??= this.fetchProfile().pipe(
      tap(user => { if (this.token()) this.profile.set(user); }),
      catchError(error => {
        this.profileRequest$ = null;
        return throwError(() => error);
      }),
      shareReplay({ bufferSize: 1, refCount: true }),
    );
    return this.profileRequest$;
  }

  logout(message: string | null = null): void {
    this.setToken(null);
    this.profile.set(null);
    this.notice.set(message);
  }

  private fetchProfile(loginToken?: string): Observable<UserProfile> {
    const context = loginToken ? new HttpContext().set(LOGIN_TOKEN, loginToken) : undefined;
    return this.http.get<UserProfile>(`${this.baseUrl}/users/me`, { context });
  }

  private readToken(): string | null {
    try {
      return this.document.defaultView?.localStorage.getItem(TOKEN_KEY) ?? null;
    } catch {
      return null;
    }
  }

  private setToken(token: string | null): void {
    this.accessToken.set(token);
    if (!token) this.profileRequest$ = null;
    try {
      const storage = this.document.defaultView?.localStorage;
      if (token) storage?.setItem(TOKEN_KEY, token);
      else storage?.removeItem(TOKEN_KEY);
    } catch {
      // Keep the current session usable when browser storage is unavailable.
    }
  }
}
