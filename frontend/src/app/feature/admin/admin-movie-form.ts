import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Observable, finalize } from 'rxjs';
import { errorMessage } from '../../core/http-error';
import { Movie } from '../../core/models/movie';
import { MovieService, MovieWrite } from '../../core/service/movie.service';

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

  protected readonly movie = signal<Movie | null>(null);
  protected readonly editing = signal(false);
  protected readonly loading = signal(false);
  protected readonly submitting = signal(false);
  protected readonly errorText = signal<string | null>(null);
  protected readonly genresText = computed(() => this.movie()?.genres.join(', ') ?? '');

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id');
    if (!id) return;

    this.editing.set(true);
    this.loading.set(true);
    this.api.get(id)
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.loading.set(false)))
      .subscribe({
        next: movie => this.movie.set(movie),
        error: error => this.errorText.set(errorMessage(error, 'Unable to load this movie.')),
      });
  }

  protected submit(event: Event): void {
    event.preventDefault();
    if (this.submitting() || this.loading()) return;

    const value = readMovie(event.currentTarget as HTMLFormElement);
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
}

function readMovie(form: HTMLFormElement): MovieWrite | null {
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
