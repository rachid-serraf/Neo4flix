import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { API_BASE_URL } from './api-config';
import { AuthService } from './service/auth.service';
import { authInterceptor } from './auth.interceptor';

const tokenKey = 'neo4flix.token';
const profile = { id: 'user-1', username: 'fan', email: 'fan@example.test', role: 'USER', twoFactorEnabled: false };

describe('Gateway authentication', () => {
  let client: HttpClient;
  let http: HttpTestingController;
  let session: AuthService;

  beforeEach(() => {
    localStorage.setItem(tokenKey, 'saved-token');
    TestBed.configureTestingModule({ providers: [
      provideHttpClient(withInterceptors([authInterceptor])), provideHttpClientTesting(),
      { provide: API_BASE_URL, useValue: '/api/' },
    ] });
    client = TestBed.inject(HttpClient);
    http = TestBed.inject(HttpTestingController);
    session = TestBed.inject(AuthService);
  });

  afterEach(() => {
    localStorage.removeItem(tokenKey);
    http.verify();
  });

  it('keeps the bearer token off public auth requests, other origins, and non-API paths', async () => {
    const login = firstValueFrom(session.login({ email: profile.email, password: 'wrong' }));
    const request = http.expectOne('/api/users/auth/login');
    expect(request.request.headers.has('Authorization')).toBe(false);
    request.flush(null, { status: 401, statusText: 'Unauthorized' });
    await expect(login).rejects.toMatchObject({ status: 401, message: 'The email or password is incorrect.' });

    for (const url of ['https://artwork.example.test/api/poster', '/api-assets/poster']) {
      client.get(url).subscribe();
      const asset = http.expectOne(url);
      expect(asset.request.headers.has('Authorization')).toBe(false);
      asset.flush({});
    }
    expect(session.token()).toBe('saved-token');
  });

  it('can retry a transient restore failure, then clears the active session when its token is rejected', async () => {
    session.restore();
    const restore = http.expectOne('/api/users/me');
    expect(restore.request.headers.get('Authorization')).toBe('Bearer saved-token');
    restore.error(new ProgressEvent('error'));
    expect(session.token()).toBe('saved-token');
    expect(session.sessionNotice()).toContain('Check your connection');

    session.restore();
    http.expectOne('/api/users/me').flush(profile);
    expect(session.user()).toEqual(profile);
    expect(session.sessionNotice()).toBeNull();

    const protectedRequest = firstValueFrom(client.get('/api/ratings'));
    http.expectOne('/api/ratings').flush(null, { status: 401, statusText: 'Unauthorized' });
    await expect(protectedRequest).rejects.toMatchObject({ status: 401 });
    expect(session.user()).toBeNull();
    expect(session.sessionNotice()).toContain('log in again');
    expect(localStorage.getItem(tokenKey)).toBeNull();
  });

  it('does not let a late 401 from an old token clear a newly verified session', async () => {
    const previous = firstValueFrom(client.get('/api/ratings'));
    const pending = http.expectOne('/api/ratings');
    const login = firstValueFrom(session.login({ email: profile.email, password: 'FixturePass123!' }));
    http.expectOne('/api/users/auth/login').flush({ token: 'new-token', tokenType: 'Bearer', expiresIn: 300 });
    http.expectOne('/api/users/me').flush(profile);
    await login;

    pending.flush(null, { status: 401, statusText: 'Unauthorized' });
    await expect(previous).rejects.toMatchObject({ status: 401 });
    expect(session.user()).toEqual(profile);
    expect(localStorage.getItem(tokenKey)).toBe('new-token');
  });
});
