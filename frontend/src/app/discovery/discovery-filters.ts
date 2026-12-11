import { Component, input } from '@angular/core';
import { genres } from '../catalog/movie-previews';

@Component({
  selector: 'app-discovery-filters', templateUrl: './discovery-filters.html',
  styles: `form { display: grid; gap: 14px; padding: clamp(16px, 2.4vw, 28px); background: var(--surface-low); border: 1px solid var(--hairline); border-radius: var(--r-md); }
    .fields { display: grid; grid-template-columns: repeat(auto-fit,minmax(min(100%, 155px),1fr)); gap: 12px; }
    .field.query { grid-column: 1/-1; } .tools { display: flex; justify-content: space-between; align-items: center; gap: 12px; }
    h2 { display: inline-flex; align-items: center; gap: 8px; font-size: 18px; } h2 .icon { color: var(--accent); }
    button[type=reset] { cursor: pointer; color: var(--accent); font-size: 13px; }`,
})
export class DiscoveryFilters {
  readonly withQuery = input(false);
  readonly query = input('');
  readonly genre = input('');
  protected readonly genres = genres;
}
