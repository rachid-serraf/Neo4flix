import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { catchError, map, of } from 'rxjs';
import { AuthService } from './service/auth.service';

export const adminGuard: CanActivateFn = (_route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const toLogin = () => router.createUrlTree(['/login'], { queryParams: { returnTo: state.url } });

  if (auth.isAdmin()) return true;
  if (!auth.token()) return toLogin();

  return auth.ensureUser().pipe(
    map(() => (auth.isAdmin() ? true : router.createUrlTree(['/']))),
    catchError(() => of(toLogin())),
  );
};
