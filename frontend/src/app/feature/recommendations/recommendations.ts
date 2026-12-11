import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CollectionHeading } from '../layout/collection-heading';

@Component({
  selector: 'app-recommendations', imports: [CollectionHeading, RouterLink],
  templateUrl: './recommendations.html',
})
export class Recommendations {
  // TODO: Fetch the signed-in user's personalized movies from the recommendation service.
}
