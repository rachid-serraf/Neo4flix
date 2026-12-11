import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MovieCard } from './movie-card';
import { genres, moviePreviews } from './movie-previews';

@Component({
  selector: 'app-movie-catalog',
  imports: [MovieCard, RouterLink],
  templateUrl: './movie-catalog.html',
  styleUrl: './movie-catalog.scss',
})
export class MovieCatalog {
  protected readonly movies = moviePreviews;
  protected readonly genres = genres;
}
