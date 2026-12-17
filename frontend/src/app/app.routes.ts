import { inject } from '@angular/core';
import { RedirectCommand, ResolveFn, Router, Routes } from '@angular/router';
import { catchError, of } from 'rxjs';
import { Movie } from './core/models/movie';
import { Home } from './feature/home/home';
import { MovieService } from './core/service/movie.service';
import { adminGuard } from './core/admin.guard';

const movieResolver: ResolveFn<Movie> = route => {
  const router = inject(Router);
  const id = route.paramMap.get('id');
  if (!id) return new RedirectCommand(router.parseUrl('/search'));

  return inject(MovieService).get(id).pipe(
    catchError(() => of(new RedirectCommand(router.parseUrl('/search')))),
  );
};

export const routes: Routes = [
  { path: '', component: Home, pathMatch: 'full', title: 'Neo4flix — Movie discovery', data: { browseBackLabel: 'Back to catalog' } },
  { path: 'login', title: 'Log in · Neo4flix', loadComponent: () => import('./feature/auth/login').then(m => m.Login) },
  { path: 'register', title: 'Create an account · Neo4flix', loadComponent: () => import('./feature/auth/registration').then(m => m.Registration) },
  { path: 'account/security', title: 'Account security · Neo4flix', loadComponent: () => import('./feature/account/two-factor-settings').then(m => m.TwoFactorSettings) },
  { path: 'search', title: 'Search movies · Neo4flix', data: { browseBackLabel: 'Back to search results' }, loadComponent: () => import('./feature/discovery/search-page').then(m => m.SearchPage) },
  { path: 'recommendations', title: 'Recommendations · Neo4flix', loadComponent: () => import('./feature/recommendations/recommendations').then(m => m.Recommendations) },
  { path: 'watchlist', title: 'Watchlist · Neo4flix', loadComponent: () => import('./feature/watchlist/watchlist').then(m => m.Watchlist) },
  { path: 'ratings', title: 'My Ratings · Neo4flix', loadComponent: () => import('./feature/ratings/my-ratings').then(m => m.MyRatings) },
  {
    path: 'admin/movies/new', title: 'Add movie · Neo4flix', canActivate: [adminGuard],
    loadComponent: () => import('./feature/admin/admin-movie-form').then(m => m.AdminMovieForm),
  },
  {
    path: 'admin/movies/:id/edit', title: 'Edit movie · Neo4flix', canActivate: [adminGuard],
    loadComponent: () => import('./feature/admin/admin-movie-form').then(m => m.AdminMovieForm),
  },
  {
    path: 'movies/:id', resolve: { movie: movieResolver }, children: [
      { path: '', pathMatch: 'full', title: 'Movie details · Neo4flix', loadComponent: () => import('./feature/movies/movie-details').then(m => m.MovieDetails) },
      { path: 'rate', title: 'Rate a movie · Neo4flix', loadComponent: () => import('./feature/ratings/rating-editor').then(m => m.RatingEditor) },
      { path: 'share', title: 'Share with friends · Neo4flix', loadComponent: () => import('./feature/sharing/share-movie').then(m => m.ShareMovie) },
    ],
  },
  { path: '**', redirectTo: '' },
];
