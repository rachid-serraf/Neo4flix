import { Movie } from './movie';

export interface Recommendation {
  readonly movieId: string;
  readonly title: string;
  readonly year: number | null;
  readonly genres: string[];
  readonly score: number | null;
  readonly posterUrl: string | null;
  readonly backdropUrl: string | null;
  readonly description: string | null;
  readonly releaseDate: string | null;
  readonly runtime: number | null;
  readonly averageRating: number | null;
  readonly ratingCount: number | null;
  readonly imdbId: string | null;
  readonly tmdbId: number | null;
  readonly tmdbVoteAverage: number | null;
  readonly tmdbVoteCount: number | null;
}

export interface RecommendationPage {
  readonly items: Recommendation[];
  readonly page: number;
  readonly size: number;
  readonly total: number;
}

export function toMovie(recommendation: Recommendation): Movie {
  return {
    id: recommendation.movieId,
    title: recommendation.title,
    releaseYear: recommendation.year,
    genres: recommendation.genres,
    averageRating: recommendation.averageRating,
    ratingCount: recommendation.ratingCount ?? 0,
    description: recommendation.description,
    posterUrl: recommendation.posterUrl,
    backdropUrl: recommendation.backdropUrl,
    imdbId: recommendation.imdbId,
    tmdbId: recommendation.tmdbId,
    releaseDate: recommendation.releaseDate,
    runtime: recommendation.runtime,
    tmdbVoteAverage: recommendation.tmdbVoteAverage,
    tmdbVoteCount: recommendation.tmdbVoteCount,
  };
}
