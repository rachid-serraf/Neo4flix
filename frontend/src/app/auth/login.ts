import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { films } from '../catalog/movie-previews';
import { AuthLayout } from './auth-layout';

@Component({ selector: 'app-login', imports: [AuthLayout, RouterLink], templateUrl: './login.html' })
export class Login { protected readonly poster = films.crimsonNoir; }
