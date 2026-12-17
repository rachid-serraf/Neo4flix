import { DOCUMENT } from '@angular/common';
import { HttpClient, HttpContext } from '@angular/common/http';
import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, catchError, map, of, shareReplay, switchMap, tap, throwError } from 'rxjs';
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
  readonly twoFactorEnabled: boolean;
}

export interface TwoFactorSetup {
  readonly secret: string;
  readonly otpauthUri: string;
  readonly qrCode: string;
}

export type LoginResult =
  | { readonly kind: 'session'; readonly user: UserProfile }
  | { readonly kind: 'two-factor'; readonly challengeToken: string };

interface TokenResponse {
  readonly token: string;
}

interface TwoFactorChallenge {
  readonly twoFactorRequired: boolean;
  readonly challengeToken: string;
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

  login(credentials: Credentials): Observable<LoginResult> {
    return this.http.post<TokenResponse | TwoFactorChallenge>(`${this.baseUrl}/users/auth/login`, credentials).pipe(
      switchMap(response => 'challengeToken' in response
        ? of({ kind: 'two-factor' as const, challengeToken: response.challengeToken })
        : this.fetchProfile(response.token).pipe(
            tap(user => {
              this.setToken(response.token);
              this.profile.set(user);
              this.notice.set(null);
            }),
            map(user => ({ kind: 'session' as const, user })),
          )),
    );
  }

  verifyTwoFactor(challengeToken: string, code: string): Observable<UserProfile> {
    return this.http.post<TokenResponse>(`${this.baseUrl}/users/auth/2fa/verify`, { challengeToken, code }).pipe(
      switchMap(({ token }) => this.fetchProfile(token).pipe(tap(user => {
        this.setToken(token);
        this.profile.set(user);
        this.notice.set(null);
      }))),
    );
  }

  setupTwoFactor(): Observable<TwoFactorSetup> {
    return this.http.post<TwoFactorSetup>(`${this.baseUrl}/users/me/2fa/setup`, {});
  }

  enableTwoFactor(code: string): Observable<readonly string[]> {
    return this.http.post<{ recoveryCodes: string[] }>(`${this.baseUrl}/users/me/2fa/enable`, { code }).pipe(
      map(result => result.recoveryCodes),
      tap(() => this.markTwoFactor(true)),
    );
  }

  disableTwoFactor(password: string, code: string): Observable<void> {
    return this.http.post<void>(`${this.baseUrl}/users/me/2fa/disable`, { password, code }).pipe(
      tap(() => this.markTwoFactor(false)),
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

  private markTwoFactor(enabled: boolean): void {
    this.profile.update(user => (user ? { ...user, twoFactorEnabled: enabled } : user));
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
