import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';

@Component({
  selector: 'app-search-bar',
  template: `
    <form role="search" (submit)="$event.preventDefault(); open(query.value)">
      <input #query type="search" aria-label="Search by title, genre or release year" placeholder="Title, genre or year…" />
      <button type="submit" aria-label="Open catalog search"><svg class="icon" aria-hidden="true"><use href="icons.svg#search" /></svg></button>
    </form>`,
  styles: `
    :host { display: block; min-width: 0; }
    form { position: relative; }
    input { width: 100%; height: 36px; padding: 6px 38px 6px 14px; border: 1px solid var(--hairline); border-radius: var(--r-full); background: var(--surface-high); font-size: 13px; }
    input::placeholder { color: var(--on-surface-variant); }
    button { position: absolute; inset: 0 0 0 auto; width: 36px; border-radius: 50%; cursor: pointer; color: var(--accent); }`,
})
export class SearchBar {
  private readonly router = inject(Router);
  protected open(term: string): void {
    void this.router.navigate(['/search'], { queryParams: { q: term.trim() || null } });
  }
}
