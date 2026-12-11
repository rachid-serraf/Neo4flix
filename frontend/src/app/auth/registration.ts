import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { films } from '../catalog/movie-previews';
import { AuthLayout } from './auth-layout';

@Component({ selector: 'app-registration', imports: [AuthLayout, RouterLink], templateUrl: './registration.html' })
export class Registration { protected readonly poster = films.amberDune; }
