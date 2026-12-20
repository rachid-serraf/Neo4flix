export interface MovieLink {
  readonly id: string;
  readonly title: string;
  readonly releaseYear: number | null;
}

export interface Movie {
  readonly id: string;
  readonly title: string;
  readonly releaseYear: number | null;
  readonly genres: string[];
  readonly averageRating: number | null;
  readonly ratingCount: number;
  readonly description: string | null;
  readonly posterUrl: string | null;
  readonly backdropUrl: string | null;
  readonly imdbId: string | null;
  readonly tmdbId: number | null;
  readonly releaseDate: string | null;
  readonly runtime: number | null;
  readonly tmdbVoteAverage: number | null;
  readonly tmdbVoteCount: number | null;
  readonly sequelOf?: readonly MovieLink[];
  readonly prequelOf?: readonly MovieLink[];
  readonly sameFranchise?: readonly MovieLink[];
}

export interface PageResponse<T> {
  readonly items: T[];
  readonly page: number;
  readonly size: number;
  readonly total: number;
}
