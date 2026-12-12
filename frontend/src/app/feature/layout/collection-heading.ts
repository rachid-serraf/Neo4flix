import { Component, input } from '@angular/core';

@Component({
  selector: 'app-collection-heading',
  template: `<header><div class="frame banner">
    <span class="eyebrow">{{ eyebrow() }}</span><h1 class="page-title">{{ heading() }}</h1><p class="muted">{{ description() }}</p>
  </div></header>`,
  styles: `:host { display: block; }
    header { padding-block-start: var(--site-header-height); background: radial-gradient(ellipse at 18% 0%, var(--glow), transparent 65%), var(--surface-lowest); }
    .banner { display: grid; align-content: end; justify-items: start; gap: 9px; min-height: 190px; padding-block: clamp(24px, 4vw, 54px); }
    p { max-width: 58ch; }`,
})
export class CollectionHeading {
  readonly eyebrow = input.required<string>();
  readonly heading = input.required<string>();
  readonly description = input.required<string>();
}
