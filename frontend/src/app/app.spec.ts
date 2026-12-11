import { TestBed } from '@angular/core/testing';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { App } from './app';
import { routes } from './app.routes';

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideRouter(routes, withComponentInputBinding())],
    }).compileComponents();
  });

  it('keeps the selected movie and personal score when opening a rating editor', async () => {
    const harness = await RouterTestingHarness.create('/movies/amber-dune');
    expect(harness.routeNativeElement?.querySelector('h1')?.textContent).toBe('Amber Dune');
    const edit = harness.routeNativeElement?.querySelector('a[href$="/rate"]');
    await harness.navigateByUrl(edit!.getAttribute('href')!);
    expect(harness.routeNativeElement?.querySelector('input:checked')?.getAttribute('aria-label')).toBe('4 out of 5 stars');
    await harness.navigateByUrl('/movies/crimson-noir/rate');
    expect(harness.routeNativeElement?.querySelector('h2')?.textContent).toBe('Crimson Noir');
    expect(harness.routeNativeElement?.querySelector('input:checked')).toBeNull();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    expect(app).toBeTruthy();
  });

  it('opens the featured catalog and its linked empty-state preview', async () => {
    const harness = await RouterTestingHarness.create('/');
    expect(harness.routeNativeElement?.querySelector('h1')?.textContent).toBe('Emerald Odyssey');
    const preview = harness.routeNativeElement?.querySelector<HTMLAnchorElement>('a[href$="#empty"]');
    expect(preview).toBeTruthy();
    await harness.navigateByUrl(preview!.getAttribute('href')!);
    expect(harness.routeNativeElement?.querySelector('#empty h3')?.textContent).toBe('No movies match your search');
  });
});
