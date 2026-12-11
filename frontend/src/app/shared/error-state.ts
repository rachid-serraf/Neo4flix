import { Component, input, output } from '@angular/core';

@Component({
  selector: 'app-error-state',
  template: `
    <div class="message error" role="alert">
      <svg class="icon" aria-hidden="true"><use href="icons.svg#cloud-off" /></svg>
      <h3>{{ title() }}</h3>
      <p>{{ message() }}</p>
      <button type="button" (click)="retry.emit()">
        <svg class="icon" aria-hidden="true"><use href="icons.svg#retry" /></svg>{{ retryLabel() }}
      </button>
    </div>
  `,
  styles: `
    :host { display: block; }
    .message {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: var(--g-md);
      padding: var(--section) var(--g-xl);
      border: 1px solid color-mix(in srgb, var(--error) 50%, transparent);
      border-radius: var(--r-md);
      background: color-mix(in srgb, var(--error-container) 25%, var(--surface));
      text-align: center;
    }
    .icon { color: var(--error); font-size: 48px; }
    h3 { font-size: 20px; line-height: 26px; font-weight: 600; }
    p { color: var(--on-surface-variant); max-width: 42ch; }
    button {
      display: inline-flex;
      align-items: center;
      gap: var(--g-sm);
      margin-top: var(--g-xs);
      padding: var(--g-md) var(--g-xl);
      border-radius: var(--r);
      background: var(--error);
      color: #690005;
      font-size: 14px;
      font-weight: 600;
      cursor: pointer;
    }
  `,
})
export class ErrorState {
  readonly title = input('Unable to load movies');
  readonly message = input('The catalog service could not be reached. Check your connection and try again.');
  readonly retryLabel = input('Try again');
  readonly retry = output<void>();
}
