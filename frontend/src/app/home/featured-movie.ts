import { Component, ElementRef, signal, viewChildren } from '@angular/core';
import { RouterLink } from '@angular/router';
import { featuredMovies } from '../catalog/movie-previews';
import { ArtworkTheme } from '../theme/artwork-theme';
import { WatchlistButton } from '../watchlist/watchlist-button';

@Component({
  selector: 'app-featured-movie', imports: [RouterLink, ArtworkTheme, WatchlistButton],
  templateUrl: './featured-movie.html', styleUrl: './featured-movie.scss',
})
export class FeaturedMovie {
  protected readonly features = featuredMovies;
  protected readonly active = signal(this.features[0]);
  protected readonly requested = signal(this.features[0]);
  private readonly backdrops = viewChildren<ElementRef<HTMLImageElement>>('backdrop');

  protected async select(index: number): Promise<void> {
    const next = this.features[index];
    if (next === this.requested()) return;
    this.requested.set(next);
    if (next === this.active()) return;

    const image = this.backdrops()[index].nativeElement;
    try {
      await image.decode();
    } catch {
      if (this.requested() === next) this.requested.set(this.active());
      return;
    }

    // A slower image must not replace a more recent selection.
    if (this.requested() === next && image.isConnected) this.active.set(next);
  }
}
