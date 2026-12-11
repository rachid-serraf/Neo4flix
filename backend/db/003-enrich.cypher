// 1. Link MovieLens movies to TMDB / IMDb ids (links.csv)
LOAD CSV WITH HEADERS FROM 'file:///links.csv' AS row
CALL {
  WITH row
  MATCH (m:Movie {id: toInteger(row.movieId)})
  SET m.imdbId = CASE WHEN row.imdbId = '' THEN null ELSE row.imdbId END,
      m.tmdbId = CASE WHEN row.tmdbId = '' THEN null ELSE toInteger(row.tmdbId) END
} IN TRANSACTIONS OF 5000 ROWS;

// 2. Poster, backdrop, description and extras (tmdb_movies.csv, built by fetch_tmdb.py)
LOAD CSV WITH HEADERS FROM 'file:///tmdb_movies.csv' AS row
CALL {
  WITH row
  MATCH (m:Movie {tmdbId: toInteger(row.tmdbId)})
  SET m.posterUrl = CASE WHEN row.posterUrl = '' THEN null ELSE row.posterUrl END,
      m.backdropUrl = CASE WHEN row.backdropUrl = '' THEN null ELSE row.backdropUrl END,
      m.description = CASE WHEN row.overview = '' THEN null ELSE row.overview END,
      m.runtime = CASE WHEN row.runtime = '' THEN null ELSE toInteger(row.runtime) END,
      m.releaseDate = CASE WHEN row.releaseDate = '' THEN null ELSE row.releaseDate END,
      m.tmdbVoteAverage = CASE WHEN row.voteAverage = '' THEN null ELSE toFloat(row.voteAverage) END,
      m.tmdbVoteCount = CASE WHEN row.voteCount = '' THEN null ELSE toInteger(row.voteCount) END
} IN TRANSACTIONS OF 1000 ROWS;
