import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { errorMessage } from '../../core/http-error';
import { AuthLayout } from './auth-layout';
import { AuthService } from '../../core/service/auth.service';

@Component({ selector: 'app-login', imports: [AuthLayout, RouterLink], templateUrl: './login.html' })
export class Login {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly registeredEmail: string | undefined = this.router.currentNavigation()?.extras.state?.['registeredEmail'];
  protected readonly submitting = signal(false);
  protected readonly errorText = signal<string | null>(null);
  protected readonly challengeToken = signal<string | null>(null);
  protected readonly challengeEmail = signal('');
  protected readonly usingRecoveryCode = signal(false);

  protected submit(event: Event): void {
    event.preventDefault();
    if (this.submitting()) return;
    const fields = new FormData(event.currentTarget as HTMLFormElement);
    const email = String(fields.get('email') ?? '').trim();
    const password = String(fields.get('password') ?? '');

    this.errorText.set(null);
    this.submitting.set(true);
    this.auth.login({ email, password })
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.submitting.set(false)))
      .subscribe({
        next: result => {
          if (result.kind === 'two-factor') {
            this.challengeEmail.set(email);
            this.challengeToken.set(result.challengeToken);
            return;
          }
          this.finish();
        },
        error: error => this.errorText.set(errorMessage(error, 'Unable to log in. Try again.')),
      });
  }

  protected verify(event: Event): void {
    event.preventDefault();
    if (this.submitting()) return;
    const token = this.challengeToken();
    if (!token) return;
    const fields = new FormData(event.currentTarget as HTMLFormElement);
    const code = String(fields.get('code') ?? '').trim();
    if (!code) return;

    this.errorText.set(null);
    this.submitting.set(true);
    this.auth.verifyTwoFactor(token, code)
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.submitting.set(false)))
      .subscribe({
        next: () => this.finish(),
        error: error => this.errorText.set(errorMessage(error, 'Unable to verify the code. Try again.')),
      });
  }

  protected cancelChallenge(): void {
    this.challengeToken.set(null);
    this.errorText.set(null);
    this.usingRecoveryCode.set(false);
  }

  private finish(): void {
    const target = this.route.snapshot.queryParamMap.get('returnTo') ?? '';
    void this.router.navigateByUrl(/^\/(?:ratings|watchlist|movies\/[\w%-]+(?:\/rate)?|admin\/movies\/(?:new|[\w%-]+\/edit)|account\/security)$/.test(target) ? target : '/');
  }
}
