import { Component, input, model } from '@angular/core';

@Component({
  selector: 'app-star-picker',
  template: `<fieldset [disabled]="disabled()"><legend>Your rating</legend>
    <p>Choose 0.5 to 5 stars.</p><div class="stars">
    @for (star of stars; track star) {
      <label [class.selected]="star === score()">
        <input type="radio" name="movie-rating" [value]="star" [checked]="score() === star" required
          (change)="score.set(star)" [attr.aria-label]="star + ' out of 5 stars'" />
        {{ star }} <svg class="icon" aria-hidden="true"><use href="icons.svg#star" /></svg>
      </label>
    }</div></fieldset>`,
  styles: `fieldset { margin: 0; padding: 18px; border: 1px solid var(--hairline); border-radius: var(--r-md); background: var(--surface-low); }
    legend { padding-inline: 6px; font: 600 16px var(--heading); } p { margin-bottom: var(--g-md); color: var(--on-surface-variant); }
    .stars { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 4px; max-width: 24rem; }
    label { display: flex; align-items: center; justify-content: center; gap: 2px; position: relative; min-height: 44px;
      border: 1px solid var(--outline-variant); border-radius: var(--r); font-size: .875rem; }
    label:hover { border-color: var(--accent); } .selected { border-color: var(--accent); background: var(--poster-accent); color: var(--on-accent); font-weight: 700; }
    label:has(:focus-visible) { outline: 2px solid var(--accent); outline-offset: 2px; }
    input { position: absolute; inset: 0; opacity: 0; margin: 0; width: 100%; height: 100%; cursor: pointer; }`,
})
export class StarPicker {
  readonly score = model<number | null>(null);
  readonly disabled = input(false);
  protected readonly stars = [0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5];
}
