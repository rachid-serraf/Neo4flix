import {
  afterRenderEffect, booleanAttribute, computed, Directive, ElementRef, inject, input, signal,
} from '@angular/core';
import { Router } from '@angular/router';
import { PosterPalette, posterPalette } from './poster-color';
import { rememberPosterPalette } from './remembered-theme';

@Directive({
  selector: 'img[appArtworkTheme]',
  host: {
    '[attr.crossorigin]': 'useCors() ? "anonymous" : null',
    '[attr.src]': 'imageSrc()',
    '[hidden]': 'unavailable()',
    '(load)': 'onLoad()',
    '(error)': 'onError()',
  },
})
export class ArtworkTheme {
  // Only the lead image sets the page palette; thumbnails don't sample their pixels.
  readonly appArtworkTheme = input(true, { transform: booleanAttribute });
  readonly artworkSource = input.required<string | null>();
  private readonly image = inject<ElementRef<HTMLImageElement>>(ElementRef).nativeElement;
  private readonly router = inject(Router);
  private readonly corsRejected = signal<string | null>(null);
  private readonly failedSource = signal<string | null>(null);
  private cached?: { url: string; palette: PosterPalette };

  protected readonly useCors = computed(() => {
    const source = this.artworkSource();
    return !!source && this.appArtworkTheme() && this.corsRejected() !== source && /^https?:\/\//i.test(source);
  });
  protected readonly imageSrc = computed(() => {
    const source = this.artworkSource();
    if (!this.useCors() || !source?.startsWith('https://image.tmdb.org/')) return source;

    // TMDB only sends CORS headers with an Origin. Keep this request separate from the thumbnail cache.
    const url = new URL(source);
    url.searchParams.set('neo4flix-theme', '1');
    return url.href;
  });
  protected readonly unavailable = computed(() => !this.artworkSource() || this.failedSource() === this.artworkSource());

  constructor() {
    afterRenderEffect(() => {
      if (!this.appArtworkTheme() || !this.imageSrc()) return;
      // Reattaching the cached catalog doesn't fire a new image load event.
      this.router.lastSuccessfulNavigation();
      if (this.image.complete && this.image.naturalWidth) this.sample();
    });
  }

  protected onLoad(): void {
    this.failedSource.set(null);
    this.sample();
  }

  protected onError(): void {
    const source = this.artworkSource();
    if (this.useCors()) this.corsRejected.set(source);
    else this.failedSource.set(source);
  }

  private sample(): void {
    const url = this.image.currentSrc || this.image.src;
    if (!this.appArtworkTheme() || !this.image.isConnected || !url) return;
    if (this.cached?.url === url) {
      rememberPosterPalette(this.image.ownerDocument, this.cached.palette);
      return;
    }
    const canvas = this.image.ownerDocument.createElement('canvas');
    canvas.width = canvas.height = 40;
    try {
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(this.image, 0, 0, 40, 40);
      this.cached = { url, palette: posterPalette(ctx.getImageData(0, 0, 40, 40).data) };
      rememberPosterPalette(this.image.ownerDocument, this.cached.palette);
    } catch {
      // Artwork that cannot be sampled leaves the last theme in place.
    }
  }
}
