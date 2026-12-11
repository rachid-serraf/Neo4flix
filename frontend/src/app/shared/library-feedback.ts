import { Component, input } from '@angular/core';
import { LibraryFeedback as Feedback } from '../core/library-mutation';

@Component({
  selector: 'app-library-feedback',
  template: `@if (state(); as result) {
    @if (result.kind === 'error') { <p role="alert" class="form-error">{{ result.text }}</p> }
    @else if (result.kind === 'success') { <p role="status">{{ result.text }}</p> }
  }`,
  styles: `:host:empty { display: none; }`,
})
export class LibraryFeedback {
  readonly state = input.required<Feedback | null>();
}
