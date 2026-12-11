import { afterRenderEffect, booleanAttribute, Directive, ElementRef, inject, input } from '@angular/core';
import { neutralPoster, posterColor } from './poster-color';

/** Only the lead image of a screen sets its palette; grid thumbnails never compete for it. */
@Directive({
  selector: 'img[appArtworkTheme]',
  host: { '(load)': 'sample()', '(error)': 'fallback()' },
})
export class ArtworkTheme {
  readonly appArtworkTheme = input(true, { transform: booleanAttribute });
  private readonly image = inject<ElementRef<HTMLImageElement>>(ElementRef).nativeElement;
  private palette?: { url: string; color: string };

  constructor() {
    afterRenderEffect(() => {
      if (this.appArtworkTheme() && this.image.complete && this.image.naturalWidth) this.sample();
    });
  }

  protected sample(): void {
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
      // A future cross-origin poster may be visible but unreadable by canvas.
      this.fallback();
    }
  }

  protected fallback(): void {
    this.palette = undefined;
    if (this.appArtworkTheme()) this.setColor(neutralPoster);
  }
  private setColor(color: string): void {
    this.image.ownerDocument.documentElement.style.setProperty('--poster', color);
  }
}
