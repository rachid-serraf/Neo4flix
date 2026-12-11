import { Component, inject, input } from '@angular/core';
import { Router, RouterLink } from '@angular/router';

@Component({
  selector: 'app-library-sign-in', imports: [RouterLink],
  template: `<p class="muted">{{ message() }}</p>
    <a class="action primary" routerLink="/login" [queryParams]="{returnTo: router.url}">Log in</a>`,
  styles: `:host { display: grid; justify-items: start; gap: var(--g-md); }`,
})
export class LibrarySignIn {
  protected readonly router = inject(Router);
  readonly message = input.required<string>();
}
