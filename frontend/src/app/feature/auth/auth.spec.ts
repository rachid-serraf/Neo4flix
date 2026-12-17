import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, withComponentInputBinding } from '@angular/router';
import { App } from '../../app';
import { routes } from '../../app.routes';
import { API_BASE_URL } from '../../core/api-config';
import { authInterceptor } from '../../core/auth.interceptor';

const profile = { id: 'user-1', username: 'film-fan', email: 'fan@example.test', role: 'USER', twoFactorEnabled: false };
const password = 'FixturePass123!';
const tokenKey = 'neo4flix.token';

function submit(view: HTMLElement, fields: Record<string, string>): void {
  const form = view.querySelector<HTMLFormElement>('app-auth-layout form')!;
  for (const [name, value] of Object.entries(fields)) {
    form.querySelector<HTMLInputElement>(`input[name="${name}"]`)!.value = value;
  }
  form.requestSubmit();
}

describe('Account forms', () => {
  let http: HttpTestingController;
  let router: Router;

  beforeEach(() => {
    localStorage.removeItem(tokenKey);
    TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])), provideHttpClientTesting(),
        provideRouter(routes, withComponentInputBinding()), { provide: API_BASE_URL, useValue: '/api' },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
  });

  afterEach(() => {
    localStorage.removeItem(tokenKey);
    http.verify();
  });

  it('registers through the API and offers login after the account is created', async () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    await router.navigateByUrl('/register');
    fixture.detectChanges();
    const view: HTMLElement = fixture.nativeElement;

    submit(view, { username: profile.username, email: profile.email, password, confirmPassword: 'DifferentPass1!' });
    fixture.detectChanges();
    expect(view.querySelector('#confirm-error')?.textContent).toContain('The passwords do not match.');
    expect(document.activeElement).toBe(view.querySelector('input[name="confirmPassword"]'));
    http.expectNone('/api/users/auth/register');

    submit(view, { confirmPassword: password });
    const registration = http.expectOne({ method: 'POST', url: '/api/users/auth/register' });
    expect(registration.request.body).toEqual({ username: profile.username, email: profile.email, password });
    expect(registration.request.headers.has('Authorization')).toBe(false);
    registration.flush(profile, { status: 201, statusText: 'Created' });

    await vi.waitFor(() => expect(router.url).toBe('/login'));
    fixture.detectChanges();
    expect(view.querySelector('[role="status"]')?.textContent).toContain('Account created.');
    expect(view.querySelector<HTMLInputElement>('[name="email"]')?.value).toBe(profile.email);
  });

  it('logs in, displays the API profile, and clears the session on logout', async () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    await router.navigateByUrl('/login');
    fixture.detectChanges();
    const view: HTMLElement = fixture.nativeElement;

    submit(view, { email: profile.email, password });
    const login = http.expectOne({ method: 'POST', url: '/api/users/auth/login' });
    expect(login.request.body).toEqual({ email: profile.email, password });
    login.flush({ token: 'issued-token', tokenType: 'Bearer', expiresIn: 300 });
    const me = http.expectOne({ method: 'GET', url: '/api/users/me' });
    expect(me.request.headers.get('Authorization')).toBe('Bearer issued-token');
    me.flush(profile);

    await vi.waitFor(() => expect(router.url).toBe('/'));
    fixture.detectChanges();
    http.expectOne('/api/movies/genres').flush([]);
    const movies = http.expectOne('/api/movies?page=0&size=24');
    expect(movies.request.headers.get('Authorization')).toBe('Bearer issued-token');
    movies.flush({ items: [], page: 0, size: 24, total: 0 });
    expect(view.querySelector('.account-panel strong')?.textContent).toBe(profile.username);
    expect(localStorage.getItem(tokenKey)).toBe('issued-token');

    view.querySelector<HTMLButtonElement>('.account-panel button')!.click();
    fixture.detectChanges();
    expect(view.querySelector('.account-panel a[href="/login"]')).not.toBeNull();
    expect(localStorage.getItem(tokenKey)).toBeNull();
  });

  it('asks for a second factor on login and exchanges it for a session', async () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    await router.navigateByUrl('/login');
    fixture.detectChanges();
    const view: HTMLElement = fixture.nativeElement;

    submit(view, { email: profile.email, password });
    const login = http.expectOne({ method: 'POST', url: '/api/users/auth/login' });
    login.flush({ twoFactorRequired: true, challengeToken: 'challenge-token' });
    fixture.detectChanges();
    expect(localStorage.getItem(tokenKey)).toBeNull();
    expect(view.querySelector('form[aria-label="Two-factor verification"]')).not.toBeNull();
    http.expectNone('/api/users/me');

    submit(view, { code: '123456' });
    const verify = http.expectOne({ method: 'POST', url: '/api/users/auth/2fa/verify' });
    expect(verify.request.body).toEqual({ challengeToken: 'challenge-token', code: '123456' });
    expect(verify.request.headers.has('Authorization')).toBe(false);
    verify.flush({ token: 'second-factor-token', tokenType: 'Bearer', expiresIn: 300 });
    const me = http.expectOne({ method: 'GET', url: '/api/users/me' });
    expect(me.request.headers.get('Authorization')).toBe('Bearer second-factor-token');
    me.flush({ ...profile, twoFactorEnabled: true });

    await vi.waitFor(() => expect(router.url).toBe('/'));
    expect(localStorage.getItem(tokenKey)).toBe('second-factor-token');
    fixture.detectChanges();
    http.expectOne('/api/movies/genres').flush([]);
    http.expectOne('/api/movies?page=0&size=24').flush({ items: [], page: 0, size: 24, total: 0 });
  });

  it('shows a verification error and lets the user switch to a recovery code', async () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    await router.navigateByUrl('/login');
    fixture.detectChanges();
    const view: HTMLElement = fixture.nativeElement;

    submit(view, { email: profile.email, password });
    http.expectOne('/api/users/auth/login').flush({ twoFactorRequired: true, challengeToken: 'challenge-token' });
    fixture.detectChanges();

    submit(view, { code: '000000' });
    http.expectOne('/api/users/auth/2fa/verify').flush(null, { status: 401, statusText: 'Unauthorized' });
    fixture.detectChanges();
    expect(view.querySelector('[role="alert"]')?.textContent).toContain('verification code is invalid');
    expect(localStorage.getItem(tokenKey)).toBeNull();

    const toggle = [...view.querySelectorAll<HTMLButtonElement>('form[aria-label="Two-factor verification"] button')]
      .find(button => button.textContent?.includes('recovery code'))!;
    toggle.click();
    fixture.detectChanges();
    expect(view.querySelector<HTMLInputElement>('input[name="code"]')?.getAttribute('inputmode')).toBe('text');
  });

  it('allows retry after rejected credentials and never saves a token if profile loading fails', async () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    await router.navigateByUrl('/login');
    fixture.detectChanges();
    const view: HTMLElement = fixture.nativeElement;

    submit(view, { email: profile.email, password: 'wrong' });
    http.expectOne('/api/users/auth/login').flush(null, { status: 401, statusText: 'Unauthorized' });
    fixture.detectChanges();
    expect(view.querySelector('[role="alert"]')?.textContent).toContain('email or password is incorrect');
    expect(view.querySelector<HTMLInputElement>('[name="email"]')?.value).toBe(profile.email);

    submit(view, { password });
    http.expectOne('/api/users/auth/login').flush({ token: 'new-token', tokenType: 'Bearer', expiresIn: 300 });
    http.expectOne('/api/users/me').error(new ProgressEvent('error'));
    fixture.detectChanges();
    expect(view.querySelector('[role="alert"]')?.textContent).toContain('Check your connection');
    expect(view.querySelector<HTMLButtonElement>('button[type="submit"]')?.disabled).toBe(false);
    expect(localStorage.getItem(tokenKey)).toBeNull();
    expect(router.url).toBe('/login');
  });
});
