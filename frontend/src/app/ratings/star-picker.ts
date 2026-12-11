import { Component, input, linkedSignal } from '@angular/core';

@Component({
  selector: 'app-star-picker',
  template: `<fieldset><legend>Your rating</legend><div class="stars">
    @for (star of stars; track star) { <label [class.lit]="star <= score()"><input type="radio" name="movie-rating" [value]="star" [checked]="score() === star" (change)="score.set(star)" [attr.aria-label]="star + ' out of 5 stars'" />
      <svg class="icon" aria-hidden="true"><use href="icons.svg#star" /></svg></label> }
    </div><p aria-live="polite">{{ score() ? score() + ' / 5 · ' + labels[score() - 1] : 'Choose a star to rate this film' }}</p></fieldset>`,
  styles: `fieldset { margin: 0; padding: 18px; border: 1px solid var(--hairline); border-radius: var(--r-md); background: var(--surface-low); }
    legend { padding-inline: 6px; font: 600 16px var(--heading); } .stars { display: flex; gap: 4px; flex-wrap: wrap; }
    label { display: grid; place-items: center; position: relative; width: clamp(36px, 9vw, 48px); height: 46px; border-radius: 8px; color: var(--outline-variant); font-size: 30px; }
    .lit { color: var(--star); } label:has(:focus-visible) { outline: 2px solid var(--accent); }
    input { position: absolute; inset: 0; opacity: 0; margin: 0; width: 100%; height: 100%; cursor: pointer; } p { margin-top: 8px; color: var(--on-surface-variant); font-size: 13px; }`,
})
export class StarPicker {
  readonly initial = input(0);
  protected readonly score = linkedSignal(() => this.initial());
  protected readonly stars = [1, 2, 3, 4, 5];
  protected readonly labels = ['Not for me', 'Fair', 'Good', 'Great', 'Loved it'];
}
