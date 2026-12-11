import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MovieCard } from '../catalog/movie-card';
import { watchlistPreview } from '../catalog/movie-previews';
import { CollectionHeading } from '../layout/collection-heading';

@Component({
  selector: 'app-watchlist', imports: [MovieCard, CollectionHeading, RouterLink],
  templateUrl: './watchlist.html',
})
export class Watchlist { protected readonly saved = watchlistPreview; }
