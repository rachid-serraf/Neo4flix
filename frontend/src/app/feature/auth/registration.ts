import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { errorMessage } from '../../core/http-error';
import { AuthLayout } from './auth-layout';
import { AuthService } from '../../core/service/auth.service';

@Component({ selector: 'app-registration', imports: [AuthLayout, RouterLink], templateUrl: './registration.html' })
export class Registration {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly submitting = signal(false);
  protected readonly errorText = signal<string | null>(null);
  protected readonly passwordMismatch = signal(false);

  protected submit(event: Event): void {
    event.preventDefault();
    if (this.submitting()) return;
    const form = event.currentTarget as HTMLFormElement;
    const fields = new FormData(form);
    const username = String(fields.get('username') ?? '').trim();
    const email = String(fields.get('email') ?? '').trim();
    const password = String(fields.get('password') ?? '');
    this.errorText.set(null);
    this.passwordMismatch.set(password !== fields.get('confirmPassword'));
    if (this.passwordMismatch()) {
      form.querySelector<HTMLInputElement>('[name="confirmPassword"]')?.focus();
      return;
    }

    this.submitting.set(true);
    this.auth.register({ username, email, password })
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.submitting.set(false)))
      .subscribe({
        next: user => void this.router.navigate(['/login'], { queryParamsHandling: 'preserve', state: { registeredEmail: user.email } }),
        error: error => this.errorText.set(errorMessage(error, 'Unable to create your account. Try again.')),
      });
  }
}
