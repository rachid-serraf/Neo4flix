import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ratingPreviews } from '../catalog/movie-previews';
import { CollectionHeading } from '../layout/collection-heading';

@Component({
  selector: 'app-my-ratings', imports: [CollectionHeading, RouterLink],
  templateUrl: './my-ratings.html', styleUrl: './my-ratings.scss',
})
export class MyRatings { protected readonly entries = ratingPreviews; }
