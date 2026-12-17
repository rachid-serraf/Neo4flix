import { HttpErrorResponse } from '@angular/common/http';
import { of, throwError } from 'rxjs';

function messageFor(response: HttpErrorResponse, path: string): string {
  switch (response.status) {
    case 0: return 'Cannot reach Neo4flix. Check your connection and try again.';
    case 400: return path.startsWith('/movies') && typeof response.error?.error === 'string'
      ? response.error.error
      : path === '/users/me/2fa/enable' ? 'The verification code is incorrect or has expired.'
      : path === '/users/me/2fa/disable' ? 'The password or verification code is incorrect.'
      : 'Check the information you entered and try again.';
    case 401: return path === '/users/auth/login' ? 'The email or password is incorrect.'
      : path === '/users/auth/2fa/verify' ? 'The verification code is invalid or has expired. Try again.'
      : 'Please log in again to continue.';
    case 403: return 'Your account does not have permission to do that.';
    case 404: return path === '/users/me' ? 'This account could not be found. Log in again.'
      : path.startsWith('/movies/') ? 'The requested movie could not be found.' : 'The requested item could not be found.';
    case 409: return path === '/users/auth/register' ? 'That email address or username is already in use. Try another or log in.'
      : path.startsWith('/users/me/2fa') ? 'Two-factor authentication is already enabled.'
      : 'There was a conflict. Check your changes and try again.';
    case 429: return 'Too many requests. Wait a moment and try again.';
    default: return 'Neo4flix could not complete the request. Please try again.';
  }
}

export class ApiError extends Error {
  readonly status: number;

  constructor(response: HttpErrorResponse, path: string) {
    super(messageFor(response, path), { cause: response });
    this.status = response.status;
  }
}

export function errorMessage(error: unknown, fallback = 'Something went wrong while loading movies.'): string {
  return error instanceof ApiError ? error.message : fallback;
}

// For optional relationships: a missing personal rating or an already removed entry.
export function absentOn404(error: unknown) {
  return error instanceof ApiError && error.status === 404 ? of(null) : throwError(() => error);
}
