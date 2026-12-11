CREATE CONSTRAINT user_id       IF NOT EXISTS FOR (u:User)  REQUIRE u.id IS UNIQUE;
CREATE CONSTRAINT user_email    IF NOT EXISTS FOR (u:User)  REQUIRE u.email IS UNIQUE;
CREATE CONSTRAINT user_username IF NOT EXISTS FOR (u:User)  REQUIRE u.username IS UNIQUE;
CREATE CONSTRAINT movie_id      IF NOT EXISTS FOR (m:Movie) REQUIRE m.id IS UNIQUE;
CREATE CONSTRAINT genre_name    IF NOT EXISTS FOR (g:Genre) REQUIRE g.name IS UNIQUE;
CREATE INDEX      movie_title   IF NOT EXISTS FOR (m:Movie) ON (m.title);
CREATE INDEX      movie_year    IF NOT EXISTS FOR (m:Movie) ON (m.releaseYear);
CREATE INDEX      movie_tmdb    IF NOT EXISTS FOR (m:Movie) ON (m.tmdbId);
CREATE INDEX      movie_imdb    IF NOT EXISTS FOR (m:Movie) ON (m.imdbId);
