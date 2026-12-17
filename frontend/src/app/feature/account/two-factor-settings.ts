import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { errorMessage } from '../../core/http-error';
import { AuthService, TwoFactorSetup } from '../../core/service/auth.service';
import { CollectionHeading } from '../layout/collection-heading';
import { LibrarySignIn } from '../../shared/library-sign-in';

@Component({
  selector: 'app-two-factor-settings',
  imports: [CollectionHeading, LibrarySignIn, RouterLink],
  templateUrl: './two-factor-settings.html',
  styleUrl: './two-factor-settings.scss',
})
export class TwoFactorSettings {
  protected readonly auth = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly setup = signal<TwoFactorSetup | null>(null);
  protected readonly recoveryCodes = signal<readonly string[] | null>(null);
  protected readonly pending = signal(false);
  protected readonly errorText = signal<string | null>(null);
  protected readonly statusText = signal<string | null>(null);
  protected readonly disabling = signal(false);
  protected readonly showSecret = signal(false);
  protected readonly copied = signal(false);

  protected startSetup(): void {
    if (this.pending()) return;
    this.errorText.set(null);
    this.statusText.set(null);
    this.recoveryCodes.set(null);
    this.pending.set(true);
    this.auth.setupTwoFactor()
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.pending.set(false)))
      .subscribe({
        next: setup => this.setup.set(setup),
        error: error => this.errorText.set(errorMessage(error, 'Unable to start two-factor setup. Try again.')),
      });
  }

  protected enable(event: Event): void {
    event.preventDefault();
    if (this.pending()) return;
    const fields = new FormData(event.currentTarget as HTMLFormElement);
    const code = String(fields.get('code') ?? '').trim();
    if (!code) return;
    this.errorText.set(null);
    this.pending.set(true);
    this.auth.enableTwoFactor(code)
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.pending.set(false)))
      .subscribe({
        next: codes => {
          this.setup.set(null);
          this.recoveryCodes.set(codes);
          this.statusText.set('Two-factor authentication is now on. Save your recovery codes somewhere safe.');
        },
        error: error => this.errorText.set(errorMessage(error, 'Unable to enable two-factor authentication. Try again.')),
      });
  }

  protected disable(event: Event): void {
    event.preventDefault();
    if (this.pending()) return;
    const form = event.currentTarget as HTMLFormElement;
    const fields = new FormData(form);
    const password = String(fields.get('password') ?? '');
    const code = String(fields.get('code') ?? '').trim();
    if (!password || !code) return;
    this.errorText.set(null);
    this.pending.set(true);
    this.auth.disableTwoFactor(password, code)
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.pending.set(false)))
      .subscribe({
        next: () => {
          form.reset();
          this.disabling.set(false);
          this.recoveryCodes.set(null);
          this.statusText.set('Two-factor authentication has been turned off.');
        },
        error: error => this.errorText.set(errorMessage(error, 'Unable to turn off two-factor authentication. Try again.')),
      });
  }

  protected copyCodes(): void {
    const codes = this.recoveryCodes();
    if (!codes || !navigator.clipboard) return;
    void navigator.clipboard.writeText(codes.join('\n')).then(() => {
      this.copied.set(true);
      setTimeout(() => this.copied.set(false), 2000);
    }).catch(() => undefined);
  }

  protected dismissRecoveryCodes(): void {
    this.recoveryCodes.set(null);
    this.statusText.set(null);
  }
}
