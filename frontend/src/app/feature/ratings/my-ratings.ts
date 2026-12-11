import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CollectionHeading } from '../layout/collection-heading';

@Component({
  selector: 'app-my-ratings', imports: [CollectionHeading, RouterLink],
  templateUrl: './my-ratings.html',
})
export class MyRatings {
  // TODO: Fetch the signed-in user's rating history once the rating service exposes it.
}
