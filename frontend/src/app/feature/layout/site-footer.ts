import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/service/auth.service';

@Component({
  selector: 'app-site-footer', imports: [RouterLink],
  template: `<footer><div class="frame"><p><strong>Neo4flix</strong> · Graph-powered movie discovery</p>
    <nav aria-label="Footer"><a routerLink="/search">Search</a>
      @if (!auth.user()) { <a routerLink="/login">Log in</a><a routerLink="/register">Register</a> }
    </nav>
  </div></footer>`,
  styles: `footer { background: var(--surface-lowest); border-top: 1px solid var(--hairline); color: var(--on-surface-variant); font-size: 13px; }
    .frame, nav { display: flex; align-items: center; flex-wrap: wrap; gap: 10px 20px; } .frame { justify-content: space-between; padding-block: 24px; }
    strong { color: var(--on-surface); } a:hover { color: var(--accent); }`,
})
export class SiteFooter {
  protected readonly auth = inject(AuthService);
}
