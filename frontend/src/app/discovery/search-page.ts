import { Component, input } from '@angular/core';
import { MovieCard } from '../catalog/movie-card';
import { films, moviePreviews } from '../catalog/movie-previews';
import { CollectionHeading } from '../layout/collection-heading';
import { DiscoveryFilters } from './discovery-filters';

@Component({
  selector: 'app-search-page', imports: [MovieCard, CollectionHeading, DiscoveryFilters],
  templateUrl: './search-page.html',
})
export class SearchPage {
  readonly q = input<string>();
  readonly genre = input<string>();
  protected readonly poster = films.amberDune;
  protected readonly movies = moviePreviews;
}
