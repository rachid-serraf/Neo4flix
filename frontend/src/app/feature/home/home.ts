import { Component, computed, inject, signal } from '@angular/core';
import { Movie } from '../../core/models/movie';
import { RecommendationService } from '../../core/service/recommendation.service';
import { MovieCatalog } from '../catalog/movie-catalog';
import { FeaturedMovie } from './featured-movie';

@Component({
  selector: 'app-home',
  imports: [MovieCatalog, FeaturedMovie],
  template: `<main>
    <app-featured-movie [movie]="featured()" />
    <app-movie-catalog (firstMovie)="catalogFirst.set($event)" />
  </main>`,
})
export class Home {
  private readonly recommendations = inject(RecommendationService);
  protected readonly catalogFirst = signal<Movie | null>(null);
  // Signed-in users see their top recommendation; everyone else falls back to the catalog.
  protected readonly featured = computed(() => this.recommendations.featured() ?? this.catalogFirst());
}
