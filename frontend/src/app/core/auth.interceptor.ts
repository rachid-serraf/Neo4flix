import { DOCUMENT } from '@angular/common';
import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { API_BASE_URL, LOGIN_TOKEN } from './api-config';
import { ApiError } from './http-error';
import { AuthService } from './service/auth.service';

export const authInterceptor: HttpInterceptorFn = (request, next) => {
  const baseURI = inject(DOCUMENT).baseURI;
  const gateway = new URL(inject(API_BASE_URL), baseURI);
  const url = new URL(request.url, baseURI);
  const prefix = gateway.pathname.replace(/\/+$/, '');
  if (url.origin !== gateway.origin || !url.pathname.startsWith(`${prefix}/`)) return next(request);

  const path = url.pathname.slice(prefix.length);
  const session = inject(AuthService);
  const isPublicAuth = path === '/users/auth/login' || path === '/users/auth/register' || path === '/users/auth/2fa/verify';
  const token = isPublicAuth ? null : request.context.get(LOGIN_TOKEN) ?? session.token();
  const outgoing = token && !request.headers.has('Authorization')
    ? request.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : request;

  return next(outgoing).pipe(catchError((response: unknown) => {
    if (!(response instanceof HttpErrorResponse)) return throwError(() => response);
    const error = new ApiError(response, path);
    const rejectedSession = error.status === 401 || (path === '/users/me' && error.status === 404);
    // A late response from an earlier session must not sign out the current user.
    if (rejectedSession && !isPublicAuth && session.token() &&
        outgoing.headers.get('Authorization') === `Bearer ${session.token()}`) {
      session.logout(error.message);
    }
    return throwError(() => error);
  }));
};
