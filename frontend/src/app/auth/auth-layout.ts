import { Component, input } from '@angular/core';
import { MoviePreview } from '../catalog/movie-previews';
import { FilmLayout } from '../layout/film-layout';

@Component({
  selector: 'app-auth-layout', imports: [FilmLayout],
  template: `<app-film-layout [movie]="movie()"><div class="auth-panel"><span class="eyebrow">Neo4flix / Membership</span>
    <h1 class="page-title">{{ heading() }}</h1><p class="muted">{{ description() }}</p><ng-content /></div></app-film-layout>`,
  styles: `.auth-panel { display: grid; gap: 16px; width: 100%; max-width: 480px; padding: clamp(18px, 3vw, 32px); border: 1px solid var(--hairline); border-radius: 18px; background: var(--surface-low); }
    h1 { font-size: clamp(32px, 4vw, 46px); }`,
})
export class AuthLayout {
  readonly heading = input.required<string>();
  readonly description = input.required<string>();
  readonly movie = input.required<MoviePreview>();
}
