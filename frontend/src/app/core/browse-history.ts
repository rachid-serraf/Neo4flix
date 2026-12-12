import { DOCUMENT, Location, ViewportScroller } from '@angular/common';
import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  ActivatedRouteSnapshot, BaseRouteReuseStrategy, DetachedRouteHandle, NavigationEnd, NavigationStart,
  PRIMARY_OUTLET, Router, Scroll, UrlTree, destroyDetachedRouteHandle,
} from '@angular/router';

export interface BrowseOrigin {
  readonly url: UrlTree;
  readonly label: string;
  readonly movieId: string;
  readonly listEntry: number;
  readonly directDetailEntry?: number;
}

interface Bookmark {
  origin: BrowseOrigin;
  position: [number, number];
  card: HTMLElement | null;
  cardTop: number;
  focus: HTMLElement | null;
}

/** Suspend only the public list behind a movie. A normal list visit or a reload starts fresh. */
@Injectable({ providedIn: 'root' })
export class BrowseHistory extends BaseRouteReuseStrategy {
  private readonly doc = inject(DOCUMENT);
  private readonly location = inject(Location);
  private readonly viewport = inject(ViewportScroller);
  private readonly destroyRef = inject(DestroyRef);
  private readonly source = signal<BrowseOrigin | null>(null);
  readonly origin = this.source.asReadonly();

  private router?: Router;
  private leaving?: Bookmark;
  private saved?: { handle: DetachedRouteHandle; bookmark: Bookmark };
  private returning?: { id: number; bookmark: Bookmark };

  // Connect after Router construction: the Router itself depends on this reuse strategy.
  connect(router: Router): void {
    this.router = router;
    this.destroyRef.onDestroy(() => this.discard());
    router.events.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(event => {
      if (event instanceof NavigationStart) this.start(router, event);
      if (event instanceof NavigationEnd && this.saved) {
        const path = router.parseUrl(event.urlAfterRedirects).root.children[PRIMARY_OUTLET]?.segments;
        if (path?.[0]?.path !== 'movies' || path[1]?.path !== this.saved.bookmark.origin.movieId) this.discard();
      }
      if (event instanceof Scroll && event.routerEvent.id === this.returning?.id) {
        const { id, bookmark } = this.returning;
        this.returning = undefined;
        // Scroll is emitted after activation. Apply the card offset after Angular's own history scroll.
        queueMicrotask(() => {
          if (router.lastSuccessfulNavigation()?.id !== id || router.currentNavigation()) return;
          const [x, y] = bookmark.position;
          const top = bookmark.card?.isConnected
            ? this.viewport.getScrollPosition()[1] + bookmark.card.getBoundingClientRect().top - bookmark.cardTop : y;
          this.viewport.scrollToPosition([x, top], { behavior: 'instant' });
          bookmark.focus?.focus({ preventScroll: true });
        });
      }
    });
  }

  private start(router: Router, event: NavigationStart): void {
    this.leaving = undefined;
    this.returning = undefined;
    const nav = router.currentNavigation();
    const saved = this.saved?.bookmark;
    if (saved && event.url === saved.origin.url.toString() &&
        (event.restoredState?.navigationId === saved.origin.listEntry || nav?.extras.info === saved.origin)) {
      this.returning = { id: event.id, bookmark: saved };
      return;
    }

    const label = router.routerState.snapshot.root.firstChild?.data['browseBackLabel'];
    const previous = router.lastSuccessfulNavigation();
    const path = nav?.initialUrl.root.children[PRIMARY_OUTLET]?.segments;
    if (!label || !previous?.finalUrl || path?.length !== 2 || path[0].path !== 'movies') return;
    const link = nav?.extras.info;
    const card = link instanceof HTMLElement ? link.closest<HTMLElement>('app-movie-card') ?? link : null;
    const focus = this.doc.activeElement;
    this.leaving = {
      origin: { url: previous.finalUrl, label, movieId: path[1].path, listEntry: previous.id,
        directDetailEntry: event.navigationTrigger === 'imperative' && !nav?.extras.replaceUrl && !nav?.extras.skipLocationChange
          ? event.id : undefined },
      position: this.viewport.getScrollPosition(), card, cardTop: card?.getBoundingClientRect().top ?? 0,
      focus: focus instanceof HTMLElement && card?.contains(focus) ? focus : null,
    };
  }

  override shouldDetach(route: ActivatedRouteSnapshot): boolean {
    return !!this.leaving && !!route.routeConfig?.data?.['browseBackLabel'];
  }

  override store(_route: ActivatedRouteSnapshot, handle: DetachedRouteHandle | null): void {
    if (handle && this.leaving) {
      this.discard();
      this.saved = { handle, bookmark: this.leaving };
      this.source.set(this.leaving.origin);
      this.leaving = undefined;
    } else {
      // Angular is reattaching the live view; it owns the handle again.
      this.saved = undefined;
      this.source.set(null);
    }
  }

  override shouldAttach(route: ActivatedRouteSnapshot): boolean {
    return !!this.returning && !!this.saved && !!route.routeConfig?.data?.['browseBackLabel'];
  }

  override retrieve(route: ActivatedRouteSnapshot): DetachedRouteHandle | null {
    return this.shouldAttach(route) ? this.saved!.handle : null;
  }

  href(origin: BrowseOrigin): string {
    return this.location.prepareExternalUrl(origin.url.toString());
  }

  back(event: MouseEvent, origin: BrowseOrigin): void {
    const router = this.router;
    if (!router || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (origin.directDetailEntry === router.lastSuccessfulNavigation()?.id) this.location.back();
    else void router.navigateByUrl(origin.url, { info: origin, replaceUrl: true, scroll: 'manual' });
  }

  private discard(): void {
    if (this.saved) destroyDetachedRouteHandle(this.saved.handle);
    this.saved = undefined;
    this.source.set(null);
  }
}
