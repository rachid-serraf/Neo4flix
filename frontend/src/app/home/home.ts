import { Component } from '@angular/core';
import { MovieCatalog } from '../catalog/movie-catalog';
import { FeaturedMovie } from './featured-movie';

@Component({
  selector: 'app-home',
  imports: [MovieCatalog, FeaturedMovie],
  template: '<main><app-featured-movie /><app-movie-catalog /></main>',
})
export class Home {}
