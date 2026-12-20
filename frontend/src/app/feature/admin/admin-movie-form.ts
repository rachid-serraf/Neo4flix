import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Observable, Subject, catchError, debounceTime, finalize, map, of, switchMap } from 'rxjs';
import { errorMessage } from '../../core/http-error';
import { Movie, MovieLink } from '../../core/models/movie';
import { MovieService, MovieWrite } from '../../core/service/movie.service';

type RelationKind = 'sequel' | 'prequel' | 'franchise';

@Component({
  selector: 'app-admin-movie-form',
  imports: [RouterLink],
  templateUrl: './admin-movie-form.html',
  styleUrl: './admin-movie-form.scss',
})
export class AdminMovieForm implements OnInit {
  private readonly api = inject(MovieService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly searchTerms = new Subject<{ kind: RelationKind; term: string }>();

  protected readonly movie = signal<Movie | null>(null);
  protected readonly editing = signal(false);
  protected readonly loading = signal(false);
  protected readonly submitting = signal(false);
  protected readonly errorText = signal<string | null>(null);
  protected readonly genresText = computed(() => this.movie()?.genres.join(', ') ?? '');
  protected readonly sequelOf = signal<readonly MovieLink[]>([]);
  protected readonly prequelOf = signal<readonly MovieLink[]>([]);
  protected readonly sameFranchise = signal<readonly MovieLink[]>([]);
  protected readonly sequelQuery = signal('');
  protected readonly prequelQuery = signal('');
  protected readonly franchiseQuery = signal('');
  protected readonly sequelResults = signal<Movie[]>([]);
  protected readonly prequelResults = signal<Movie[]>([]);
  protected readonly franchiseResults = signal<Movie[]>([]);

  constructor() {
    this.searchTerms.pipe(
      debounceTime(250),
      switchMap(({ kind, term }) => {
        const query = term.trim();
        if (query.length < 2) return of({ kind, movies: [] as Movie[] });
        return this.api.search({ title: query, size: 8 }).pipe(
          map(movies => ({ kind, movies: this.availableFor(kind, movies) })),
          catchError(() => of({ kind, movies: [] as Movie[] })),
        );
      }),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(({ kind, movies }) => {
      if (kind === 'sequel') this.sequelResults.set(movies);
      else if (kind === 'prequel') this.prequelResults.set(movies);
      else this.franchiseResults.set(movies);
    });
  }

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id');
    if (!id) return;

    this.editing.set(true);
    this.loading.set(true);
    this.api.get(id)
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.loading.set(false)))
      .subscribe({
        next: movie => {
          this.movie.set(movie);
          this.sequelOf.set(movie.sequelOf ?? []);
          this.prequelOf.set(movie.prequelOf ?? []);
          this.sameFranchise.set(movie.sameFranchise ?? []);
        },
        error: error => this.errorText.set(errorMessage(error, 'Unable to load this movie.')),
      });
  }

  protected submit(event: Event): void {
    event.preventDefault();
    if (this.submitting() || this.loading()) return;

    const value = readMovie(
      event.currentTarget as HTMLFormElement,
      this.sequelOf().map(link => link.id),
      this.prequelOf().map(link => link.id),
      this.sameFranchise().map(link => link.id),
    );
    if (!value) {
      this.errorText.set('Add a title, a release year, and at least one genre.');
      return;
    }

    const id = this.route.snapshot.paramMap.get('id');
    this.errorText.set(null);
    this.submitting.set(true);
    const request: Observable<Movie> = id ? this.api.update(id, value) : this.api.create(value);
    request
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.submitting.set(false)))
      .subscribe({
        next: movie => void this.router.navigate(['/movies', movie.id]),
        error: error => this.errorText.set(
          errorMessage(error, 'Unable to save the movie. Check the details and try again.'),
        ),
      });
  }

  protected onRelationSearch(kind: RelationKind, event: Event): void {
    const term = (event.target as HTMLInputElement).value;
    if (kind === 'sequel') this.sequelQuery.set(term);
    else if (kind === 'prequel') this.prequelQuery.set(term);
    else this.franchiseQuery.set(term);
    if (term.trim().length < 2) {
      if (kind === 'sequel') this.sequelResults.set([]);
      else if (kind === 'prequel') this.prequelResults.set([]);
      else this.franchiseResults.set([]);
    }
    this.searchTerms.next({ kind, term });
  }

  protected addRelation(kind: RelationKind, movie: Movie): void {
    if (this.isSelected(kind, movie.id)) return;
    const link: MovieLink = { id: movie.id, title: movie.title, releaseYear: movie.releaseYear };
    if (kind === 'sequel') {
      this.sequelOf.update(links => [...links, link]);
      this.sequelQuery.set('');
      this.sequelResults.set([]);
    } else if (kind === 'prequel') {
      this.prequelOf.update(links => [...links, link]);
      this.prequelQuery.set('');
      this.prequelResults.set([]);
    } else {
      this.sameFranchise.update(links => [...links, link]);
      this.franchiseQuery.set('');
      this.franchiseResults.set([]);
    }
  }

  protected removeRelation(kind: RelationKind, id: string): void {
    if (kind === 'sequel') this.sequelOf.update(links => links.filter(link => link.id !== id));
    else if (kind === 'prequel') this.prequelOf.update(links => links.filter(link => link.id !== id));
    else this.sameFranchise.update(links => links.filter(link => link.id !== id));
  }

  private isSelected(kind: RelationKind, id: string): boolean {
    if (kind === 'franchise') return this.sameFranchise().some(link => link.id === id);
    return this.sequelOf().some(link => link.id === id) || this.prequelOf().some(link => link.id === id);
  }

  private availableFor(kind: RelationKind, movies: Movie[]): Movie[] {
    const currentId = this.movie()?.id;
    return movies.filter(movie => movie.id !== currentId && !this.isSelected(kind, movie.id));
  }
}

function readMovie(
  form: HTMLFormElement,
  sequelOfIds: readonly string[],
  prequelOfIds: readonly string[],
  sameFranchiseIds: readonly string[],
): MovieWrite | null {
  const fields = new FormData(form);
  const title = text(fields, 'title');
  const releaseYear = number(fields, 'releaseYear');
  const genres = text(fields, 'genres').split(',').map(genre => genre.trim()).filter(Boolean);
  if (!title || releaseYear === null || !genres.length) return null;

  return {
    title,
    releaseYear,
    genres,
    description: text(fields, 'description') || null,
    posterUrl: text(fields, 'posterUrl') || null,
    backdropUrl: text(fields, 'backdropUrl') || null,
    imdbId: text(fields, 'imdbId') || null,
    tmdbId: number(fields, 'tmdbId'),
    releaseDate: text(fields, 'releaseDate') || null,
    runtime: number(fields, 'runtime'),
    tmdbVoteAverage: number(fields, 'tmdbVoteAverage'),
    tmdbVoteCount: number(fields, 'tmdbVoteCount'),
    sequelOfIds,
    prequelOfIds,
    sameFranchiseIds,
  };
}

function text(fields: FormData, name: string): string {
  return String(fields.get(name) ?? '').trim();
}

function number(fields: FormData, name: string): number | null {
  const raw = text(fields, name);
  if (!raw) return null;
  const value = Number(raw);
  return Number.isFinite(value) ? value : null;
}
