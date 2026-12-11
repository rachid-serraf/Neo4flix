import { Component, input } from '@angular/core';
import { ArtworkTheme } from '../theme/artwork-theme';
import { MoviePreview } from './movie-previews';

@Component({
  selector: 'app-movie-poster', imports: [ArtworkTheme],
  template: `<img [appArtworkTheme]="lead()" [src]="'artwork/' + movie().poster" width="360" height="540" [attr.loading]="lead() ? 'eager' : 'lazy'" alt="" />
    <div class="print" aria-hidden="true"><small>Neo4flix Pictures</small><span>{{ movie().title }}</span></div>`,
  styleUrl: './movie-poster.scss',
})
export class MoviePoster {
  readonly movie = input.required<MoviePreview>();
  readonly lead = input(false);
}
