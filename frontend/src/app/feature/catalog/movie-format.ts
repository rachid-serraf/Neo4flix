import { Movie } from '../../core/models/movie';

export function formatRuntime(minutes: number | null): string {
  if (!minutes) return '';
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  return hours ? `${hours}h ${String(remainder).padStart(2, '0')}m` : `${remainder}m`;
}

export function movieRating(movie: Movie | null) {
  if (movie?.averageRating != null) return { value: movie.averageRating, scale: 5, source: 'Neo4flix' };
  if (movie?.tmdbVoteAverage != null) return { value: movie.tmdbVoteAverage, scale: 10, source: 'TMDB' };
  return null;
}
