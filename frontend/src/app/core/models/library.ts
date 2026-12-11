export interface LibraryMovie {
  readonly movieId: string;
  readonly title: string;
  readonly posterUrl: string | null;
}

export interface MovieRating extends LibraryMovie {
  readonly value: number;
  readonly timestamp: string;
}

export interface RatingSummary {
  readonly movieId: string;
  readonly averageRating: number | null;
  readonly ratingCount: number;
}

export interface WatchlistEntry extends LibraryMovie {
  readonly addedAt: string;
}
