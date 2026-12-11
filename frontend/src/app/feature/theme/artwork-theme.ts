import {
  afterRenderEffect, booleanAttribute, computed, DestroyRef, Directive, ElementRef, inject, input, signal,
} from '@angular/core';
import { neutralPoster, posterColor } from './poster-color';

const paletteOwners = new WeakMap<Document, HTMLImageElement>();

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
  private readonly corsRejected = signal<string | null>(null);
  private readonly failedSource = signal<string | null>(null);
  private palette?: { url: string; color: string };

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
    inject(DestroyRef).onDestroy(() => this.clearColor());
    afterRenderEffect(() => {
      if (!this.appArtworkTheme() || !this.imageSrc()) this.clearColor();
      else if (this.image.complete && this.image.naturalWidth) this.sample();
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
    this.fallback();
  }

  private sample(): void {
    const url = this.image.currentSrc || this.image.src;
    if (!this.appArtworkTheme() || !url) return;
    if (this.palette?.url === url) {
      this.setColor(this.palette.color);
      return;
    }
    const canvas = this.image.ownerDocument.createElement('canvas');
    canvas.width = canvas.height = 40;
    try {
      const ctx = canvas.getContext('2d');
      if (!ctx) return this.fallback();
      ctx.drawImage(this.image, 0, 0, 40, 40);
      this.palette = { url, color: posterColor(ctx.getImageData(0, 0, 40, 40).data) };
      this.setColor(this.palette.color);
    } catch {
      // Fall back when the image cannot be read by the canvas.
      this.fallback();
    }
  }

  private fallback(): void {
    this.palette = undefined;
    if (this.appArtworkTheme()) this.setColor(neutralPoster);
  }

  private setColor(color: string): void {
    const document = this.image.ownerDocument;
    paletteOwners.set(document, this.image);
    document.documentElement.style.setProperty('--poster', color);
  }

  private clearColor(): void {
    const document = this.image.ownerDocument;
    if (paletteOwners.get(document) !== this.image) return;
    paletteOwners.delete(document);
    document.documentElement.style.removeProperty('--poster');
  }
}
