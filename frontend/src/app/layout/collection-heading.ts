import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MoviePreview } from '../catalog/movie-previews';
import { ArtworkTheme } from '../theme/artwork-theme';

@Component({
  selector: 'app-collection-heading', imports: [RouterLink, ArtworkTheme],
  template: `<header><div class="frame banner">
    <img appArtworkTheme [src]="'artwork/' + (movie().backdrop || movie().poster)" alt="" />
    <div class="intro"><span class="eyebrow">{{ eyebrow() }}</span><h1 class="page-title">{{ heading() }}</h1><p>{{ description() }}</p></div>
    <a class="film-tag" [routerLink]="['/movies', movie().id]"><span class="dot"></span>{{ movie().title }} <svg class="icon" aria-hidden="true"><use href="icons.svg#right" /></svg></a>
  </div></header>`,
  styles: `header { background: var(--surface-lowest); } .banner { position: relative; isolation: isolate; overflow: hidden; display: flex; align-items: end; justify-content: space-between; gap: 18px; flex-wrap: wrap; min-height: clamp(210px, 24vw, 310px); padding-block: clamp(24px, 4vw, 54px); }
    img { position: absolute; inset: 0 0 0 auto; height: 100%; width: 75%; object-fit: cover; object-position: 60% 40%; z-index: -2; }
    .banner::before { position: absolute; inset: 0; content: ''; z-index: -1; background: linear-gradient(90deg, var(--surface-lowest) 18%, color-mix(in srgb, var(--surface-lowest) 87%, transparent) 48%, transparent), linear-gradient(0deg, var(--surface), transparent 85%); }
    .intro { display: grid; gap: 9px; max-width: 48ch; } p { color: var(--on-surface-variant); }
    .film-tag { display: inline-flex; align-items: center; gap: 8px; padding: 5px 10px; border-radius: 20px; background: var(--surface-low); font-size: 12px; } .dot { width: 7px; height: 7px; border-radius: 50%; background: var(--accent); }`,
})
export class CollectionHeading {
  readonly movie = input.required<MoviePreview>();
  readonly eyebrow = input.required<string>();
  readonly heading = input.required<string>();
  readonly description = input.required<string>();
}
