import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, withComponentInputBinding } from '@angular/router';
import { App } from '../../app';
import { routes } from '../../app.routes';
import { API_BASE_URL } from '../../core/api-config';
import { authInterceptor } from '../../core/auth.interceptor';

const profile = { id: 'user-1', username: 'film-fan', email: 'fan@example.test', role: 'USER', twoFactorEnabled: false };
const tokenKey = 'neo4flix.token';

describe('Two-factor settings', () => {
  let http: HttpTestingController;
  let router: Router;

  beforeEach(() => {
    localStorage.setItem(tokenKey, 'session-token');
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

  async function open(account = profile) {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    await router.navigateByUrl('/account/security');
    fixture.detectChanges();
    http.expectOne('/api/users/me').flush(account);
    fixture.detectChanges();
    return { fixture, view: fixture.nativeElement as HTMLElement };
  }

  function button(view: HTMLElement, label: string): HTMLButtonElement {
    return [...view.querySelectorAll<HTMLButtonElement>('button')]
      .find(b => b.textContent?.includes(label))!;
  }

  it('enrolls an authenticator, shows the QR code and one-time recovery codes', async () => {
    const { fixture, view } = await open();

    button(view, 'Set up two-factor').click();
    const setup = http.expectOne({ method: 'POST', url: '/api/users/me/2fa/setup' });
    expect(setup.request.headers.get('Authorization')).toBe('Bearer session-token');
    setup.flush({ secret: 'GEZDGNBVGY3TQOJQ', otpauthUri: 'otpauth://totp/Neo4flix:fan?secret=GEZDGNBVGY3TQOJQ', qrCode: 'data:image/png;base64,AAAA' });
    fixture.detectChanges();
    expect(view.querySelector<HTMLImageElement>('img.qr')?.src).toBe('data:image/png;base64,AAAA');
    expect(view.querySelector('code.secret')?.textContent).toBe('GEZDGNBVGY3TQOJQ');

    const form = view.querySelector<HTMLFormElement>('form[aria-label="Confirm two-factor setup"]')!;
    form.querySelector<HTMLInputElement>('input[name="code"]')!.value = '123456';
    form.requestSubmit();
    const enable = http.expectOne({ method: 'POST', url: '/api/users/me/2fa/enable' });
    expect(enable.request.body).toEqual({ code: '123456' });
    enable.flush({ recoveryCodes: ['ABCDE-12345', 'FGHIJ-67890'] });
    await vi.waitFor(() => expect(view.querySelector('.recovery-codes')).not.toBeNull());
    expect([...view.querySelectorAll('.recovery-codes code')].map(el => el.textContent)).toEqual(['ABCDE-12345', 'FGHIJ-67890']);
    expect(view.querySelector('.pill')?.textContent).toContain('On');
  });

  it('requires the password and a code to turn off two-factor', async () => {
    const { fixture, view } = await open({ ...profile, twoFactorEnabled: true });
    expect(view.querySelector('.pill')?.textContent).toContain('On');

    button(view, 'Turn off two-factor').click();
    fixture.detectChanges();
    const form = view.querySelector<HTMLFormElement>('form[aria-label="Turn off two-factor authentication"]')!;
    form.querySelector<HTMLInputElement>('input[name="password"]')!.value = 'FixturePass123!';
    form.querySelector<HTMLInputElement>('input[name="code"]')!.value = '654321';
    form.requestSubmit();
    const disable = http.expectOne({ method: 'POST', url: '/api/users/me/2fa/disable' });
    expect(disable.request.body).toEqual({ password: 'FixturePass123!', code: '654321' });
    disable.flush(null, { status: 204, statusText: 'No Content' });
    await vi.waitFor(() => expect(view.querySelector('[role="status"]')?.textContent).toContain('turned off'));
    expect(view.querySelector('.pill')?.textContent).toContain('Off');
  });
});
