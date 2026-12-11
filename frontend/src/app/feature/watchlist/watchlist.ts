import { DatePipe } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { errorMessage } from '../../core/http-error';
import { AuthService } from '../../core/service/auth.service';
import { WatchlistService } from '../../core/service/watchlist.service';
import { ErrorState } from '../../shared/error-state';
import { LibraryFeedback } from '../../shared/library-feedback';
import { LibrarySignIn } from '../../shared/library-sign-in';
import { CollectionHeading } from '../layout/collection-heading';
import { LibraryRow } from '../layout/library-row';

@Component({
  selector: 'app-watchlist', imports: [CollectionHeading, DatePipe, ErrorState, LibraryFeedback, LibraryRow, LibrarySignIn, RouterLink],
  templateUrl: './watchlist.html',
})
export class Watchlist {
  protected readonly auth = inject(AuthService);
  protected readonly list = inject(WatchlistService);
  protected readonly loadError = computed(() => errorMessage(this.list.entries.error(), 'Unable to load your watchlist.'));
}
