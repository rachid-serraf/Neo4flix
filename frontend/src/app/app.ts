import { Component, computed, inject } from '@angular/core';
import { PRIMARY_OUTLET, Router, RouterOutlet } from '@angular/router';
import { SiteHeader } from './feature/layout/site-header';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, SiteHeader],
  templateUrl: './app.html',
  styleUrl: './app.scss'
})
export class App {
  private readonly router = inject(Router);
  protected readonly innerPage = computed(() => !!this.router.lastSuccessfulNavigation()?.finalUrl?.root.children[PRIMARY_OUTLET]?.segments.length);
}
