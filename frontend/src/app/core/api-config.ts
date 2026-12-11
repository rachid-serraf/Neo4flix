import { HttpContextToken } from '@angular/common/http';
import { InjectionToken } from '@angular/core';
import { environment } from '../../environments/environment';

export const API_BASE_URL = new InjectionToken<string>('API_BASE_URL', {
  providedIn: 'root',
  factory: () => environment.apiBaseUrl,
});

// The first profile request uses the newly issued token before the session is saved.
export const LOGIN_TOKEN = new HttpContextToken<string | null>(() => null);
