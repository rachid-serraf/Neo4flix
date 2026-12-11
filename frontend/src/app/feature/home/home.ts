import { Component, signal } from '@angular/core';
import { Movie } from '../../core/models/movie';
import { MovieCatalog } from '../catalog/movie-catalog';
import { FeaturedMovie } from './featured-movie';

@Component({
  selector: 'app-home',
  imports: [MovieCatalog, FeaturedMovie],
  template: `<main>
    <app-featured-movie [movie]="featured()" />
    <app-movie-catalog (firstMovie)="featured.set($event)" />
  </main>`,
})
export class Home {
  // TODO: Feature the signed-in user's top recommendation once the backend exposes it.
  protected readonly featured = signal<Movie | null>(null);
}
