import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ArtworkTheme } from '../theme/artwork-theme';

@Component({
  selector: 'app-auth-layout',
  imports: [RouterLink, ArtworkTheme],
  template: `
    <main class="frame workspace">
      <a class="back" routerLink="/"><svg class="icon" aria-hidden="true"><use href="icons.svg#left" /></svg>Back to catalog</a>
      <div class="spread">
        <figure class="artwork" aria-hidden="true">
          <div class="poster">
            <img appArtworkTheme [artworkSource]="artwork()" width="360" height="540" alt="" />
            <div class="print"><small>Neo4flix Pictures</small><span>Film Club</span></div>
          </div>
          <figcaption class="plate">NEO4FLIX / FILM ARCHIVE</figcaption>
        </figure>
        <section class="auth-panel" aria-labelledby="auth-title">
          <span class="eyebrow">Neo4flix / Membership</span>
          <h1 class="page-title" id="auth-title">{{ heading() }}</h1>
          <p class="muted">{{ description() }}</p>
          <ng-content />
        </section>
      </div>
    </main>`,
  styleUrl: './auth-layout.scss',
})
export class AuthLayout {
  readonly heading = input.required<string>();
  readonly description = input.required<string>();
  readonly artwork = input.required<string>();
}
