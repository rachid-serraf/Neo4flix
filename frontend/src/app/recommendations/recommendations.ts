import { Component } from '@angular/core';
import { MovieCard } from '../catalog/movie-card';
import { recommendationPreviews } from '../catalog/movie-previews';
import { DiscoveryFilters } from '../discovery/discovery-filters';
import { CollectionHeading } from '../layout/collection-heading';

@Component({
  selector: 'app-recommendations', imports: [CollectionHeading, DiscoveryFilters, MovieCard],
  templateUrl: './recommendations.html',
})
export class Recommendations { protected readonly picks = recommendationPreviews; }
