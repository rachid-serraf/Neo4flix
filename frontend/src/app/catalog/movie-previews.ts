export interface MoviePreview {
  readonly id: string;
  readonly title: string;
  readonly released: string;
  readonly runtime: string;
  readonly synopsis: string;
  readonly rating: string;
  readonly genres: readonly string[];
  readonly poster: string;
  readonly backdrop?: string;
}

export const films = {
  emeraldOdyssey: {
    id: 'emerald-odyssey', title: 'Emerald Odyssey', released: '2024-06-14', runtime: '2h 08m',
    rating: '4.9', genres: ['Adventure', 'Sci-Fi', 'Fantasy'], poster: 'emerald-odyssey.webp', backdrop: 'emerald-backdrop.webp',
    synopsis: 'A cartographer ventures into a bioluminescent canopy to map an uncharted signal, uncovering a living network older than civilization.',
  },
  amberDune: {
    id: 'amber-dune', title: 'Amber Dune', released: '2024-03-08', runtime: '2h 16m',
    rating: '4.8', genres: ['Sci-Fi', 'Adventure'], poster: 'amber-dune.svg', backdrop: 'amber-backdrop.svg',
    synopsis: 'Beneath twin suns, a desert navigator decodes an ancient orbital map that binds rival houses to one fragile oasis.',
  },
  crimsonNoir: {
    id: 'crimson-noir', title: 'Crimson Noir', released: '2023-10-27', runtime: '1h 54m',
    rating: '4.7', genres: ['Thriller', 'Sci-Fi'], poster: 'crimson-noir.svg', backdrop: 'crimson-backdrop.svg',
    synopsis: 'In a rain-lashed vertical city, an archivist follows a trail of erased memories. Each missing hour brings her closer to a stranger who remembers her life.',
  },
  orbitalDrift: {
    id: 'orbital-drift', title: 'Orbital Drift', released: '2022-09-16', runtime: '1h 48m',
    rating: '4.6', genres: ['Sci-Fi', 'Drama'], poster: 'orbital-drift.svg',
    synopsis: 'Separated from her crew above a silent Earth, an astronaut hears a familiar voice on a frequency abandoned decades ago.',
  },
  silentRidge: {
    id: 'silent-ridge', title: 'Silent Ridge', released: '2021-11-05', runtime: '1h 42m',
    rating: '4.5', genres: ['Thriller', 'Drama'], poster: 'silent-ridge.svg',
    synopsis: 'When the last mountain pass closes for winter, a ranger finds a light burning in a cabin that has stood empty since her childhood.',
  },
  velvetTempo: {
    id: 'velvet-tempo', title: 'Velvet Tempo', released: '2019-05-24', runtime: '1h 51m',
    rating: '4.6', genres: ['Drama'], poster: 'velvet-tempo.svg',
    synopsis: 'On the final night of a neighborhood jazz club, a saxophonist and her estranged bandleader try to finish a song they began twenty years ago.',
  },
  ironHorizon: {
    id: 'iron-horizon', title: 'Iron Horizon', released: '2023-07-21', runtime: '2h 02m',
    rating: '4.4', genres: ['Action', 'Thriller'], poster: 'iron-horizon.svg',
    synopsis: 'As a storm closes in on a harbor city, two bridge engineers race to guide the last train across the bay.',
  },
  glassGarden: {
    id: 'glass-garden', title: 'Glass Garden', released: '2018-04-13', runtime: '1h 36m',
    rating: '4.3', genres: ['Drama'], poster: 'glass-garden.svg',
    synopsis: 'Restoring an abandoned conservatory, a botanist pieces together her grandmother’s life from the plants she left behind.',
  },
} as const satisfies Record<string, MoviePreview>;

export const moviePreviews: readonly MoviePreview[] = Object.values(films);
export const featuredMovies = [
  { movie: films.emeraldOdyssey, match: 98 },
  { movie: films.amberDune, match: 96 },
  { movie: films.crimsonNoir, match: 94 },
];
export const genres = [...new Set(moviePreviews.flatMap(movie => movie.genres))].sort();

// Curated examples for the UI; these collections are not user records.
export const watchlistPreview: readonly MoviePreview[] = [films.crimsonNoir, films.silentRidge, films.glassGarden];
export const ratingPreviews = [
  { movie: films.emeraldOdyssey, stars: 5 },
  { movie: films.amberDune, stars: 4 },
  { movie: films.velvetTempo, stars: 4 },
];
export const recommendationPreviews = [
  { movie: films.crimsonNoir, match: 98, reason: 'Because you rated Emerald Odyssey' },
  { movie: films.orbitalDrift, match: 96, reason: 'More character-driven sci-fi' },
  { movie: films.silentRidge, match: 94, reason: 'A favorite among your friends' },
  { movie: films.glassGarden, match: 91, reason: 'Because you rated Velvet Tempo' },
];
