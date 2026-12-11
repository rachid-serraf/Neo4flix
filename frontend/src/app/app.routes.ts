import { inject } from '@angular/core';
import { RedirectCommand, ResolveFn, Router, Routes } from '@angular/router';
import { MoviePreview, moviePreviews } from './catalog/movie-previews';
import { Home } from './home/home';

const previewMovie: ResolveFn<MoviePreview> = route =>
  moviePreviews.find(movie => movie.id === route.paramMap.get('id')) ?? new RedirectCommand(inject(Router).parseUrl('/search'));

export const routes: Routes = [
  { path: '', component: Home, pathMatch: 'full', title: 'Neo4flix — Movie discovery' },
  { path: 'login', title: 'Log in · Neo4flix', loadComponent: () => import('./auth/login').then(m => m.Login) },
  { path: 'register', title: 'Create an account · Neo4flix', loadComponent: () => import('./auth/registration').then(m => m.Registration) },
  { path: 'search', title: 'Search movies · Neo4flix', loadComponent: () => import('./discovery/search-page').then(m => m.SearchPage) },
  { path: 'recommendations', title: 'Recommendations · Neo4flix', loadComponent: () => import('./recommendations/recommendations').then(m => m.Recommendations) },
  { path: 'watchlist', title: 'Watchlist · Neo4flix', loadComponent: () => import('./watchlist/watchlist').then(m => m.Watchlist) },
  { path: 'ratings', title: 'My Ratings · Neo4flix', loadComponent: () => import('./ratings/my-ratings').then(m => m.MyRatings) },
  {
    path: 'movies/:id', resolve: { movie: previewMovie }, children: [
      { path: '', pathMatch: 'full', title: 'Movie details · Neo4flix', loadComponent: () => import('./movies/movie-details').then(m => m.MovieDetails) },
      { path: 'rate', title: 'Rate a movie · Neo4flix', loadComponent: () => import('./ratings/rating-editor').then(m => m.RatingEditor) },
      { path: 'share', title: 'Share with friends · Neo4flix', loadComponent: () => import('./sharing/share-movie').then(m => m.ShareMovie) },
    ],
  },
  { path: 'states', title: 'Catalog states · Neo4flix', loadComponent: () => import('./previews/catalog-states').then(m => m.CatalogStates) },
  { path: '**', redirectTo: '' },
];
