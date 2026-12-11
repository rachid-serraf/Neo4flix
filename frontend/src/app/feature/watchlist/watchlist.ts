import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CollectionHeading } from '../layout/collection-heading';

@Component({
  selector: 'app-watchlist', imports: [CollectionHeading, RouterLink],
  templateUrl: './watchlist.html',
})
export class Watchlist {
  // TODO: Load and update the signed-in user's saved movies when the watchlist API is available.
}
