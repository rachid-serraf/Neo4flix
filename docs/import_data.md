## Automatic first-time import (recommended)
Put a TMDB API key in `.env` (get one at https://www.themoviedb.org/settings/api):
```bash
TMDB_API_KEY=your_v3_key
# or: TMDB_READ_ACCESS_TOKEN=your_v4_token
```
Then start the stack:
```bash
docker compose up --build
```
On the first run, the `neo4j-init` container waits for Neo4j, applies the schema, downloads MovieLens if the CSVs are missing, runs `002-seed.cypher`, fetches TMDB metadata, and runs `003-enrich.cypher`. It marks each stage in Neo4j (`:Meta {id:'movielens'}` / `:Meta {id:'tmdb'}`), so later `docker compose up` runs skip the heavy work.

Useful switches:
```bash
# re-fetch posters/descriptions from TMDB
TMDB_REFRESH=true docker compose up --build

# start over completely (also wipes the database)
docker compose down -v
docker compose up --build
```
If you prefer to keep MovieLens out of the init container, put `movies.csv`, `ratings.csv` and `links.csv` in `backend/db/data` yourself or set `DOWNLOAD_MOVIELENS=false`.

The manual steps below explain what the container does and how to run each part by hand.

## 1. Download the dataset
From the repo root:
```bash
mkdir -p backend/db/data
cd backend/db
curl -LO https://files.grouplens.org/datasets/movielens/ml-latest-small.zip
unzip -j ml-latest-small.zip ml-latest-small/movies.csv ml-latest-small/ratings.csv ml-latest-small/links.csv -d data
rm ml-latest-small.zip
cd ../..
```
You'll have `backend/db/data/movies.csv`, `ratings.csv` and `links.csv`: about 9.7k movies, 100k ratings and 610 users.

## 2. Let Neo4j read the CSVs
`LOAD CSV` can only read from Neo4j's import folder. `docker-compose.yml` already bind-mounts it:
```yaml
      - ./backend/db/data:/var/lib/neo4j/import
```
If you changed that, recreate Neo4j. Your data is safe, because it is stored in the `neo4j_data` volume:
```bash
docker compose up -d neo4j
```

## 3. Create `backend/db/002-seed.cypher`
```cypher
// Movies + genres
LOAD CSV WITH HEADERS FROM 'file:///movies.csv' AS row
CALL {
  WITH row
  WITH row, trim(row.title) AS t
  MERGE (m:Movie {id: toInteger(row.movieId)})
  SET m.title = CASE WHEN t =~ '.*\\(\\d{4}\\)$' THEN trim(left(t, size(t) - 7)) ELSE t END,
      m.releaseYear = CASE WHEN t =~ '.*\\(\\d{4}\\)$' THEN toInteger(left(right(t, 5), 4)) END
  WITH m, row
  UNWIND [g IN split(row.genres, '|') WHERE g <> '(no genres listed)'] AS gName
  MERGE (g:Genre {name: gName})
  MERGE (m)-[:IN_GENRE]->(g)
} IN TRANSACTIONS OF 1000 ROWS;

// Users + ratings
LOAD CSV WITH HEADERS FROM 'file:///ratings.csv' AS row
CALL {
  WITH row
  MERGE (u:User {id: 'ml-' + row.userId})
    ON CREATE SET u.username = 'ml_user_' + row.userId,
                  u.email = 'ml_user_' + row.userId + '@neo4flix.local',
                  u.role = 'USER'
  WITH u, row
  MATCH (m:Movie {id: toInteger(row.movieId)})
  MERGE (u)-[r:RATED]->(m)
  SET r.value = toFloat(row.rating),
      r.timestamp = datetime({epochSeconds: toInteger(row.timestamp)})
} IN TRANSACTIONS OF 5000 ROWS;
```
Notes:
- It uses `MERGE`, so running it twice won't create duplicates.
- The MovieLens users are fake. They have no password, so they can't log in. They exist so the recommendations have data. Your real registered users will rate movies on top of them.
- MovieLens ratings go from 0.5 to 5.0 in half steps. Decide later whether your UI uses 1-5 stars or half stars, because it affects validation in the rating-service.

## 4. Run it once
From the repo root (the password comes from your `.env`):
```bash
set -a; source .env; set +a
docker exec -i neo4j-db cypher-shell -u "${NEO4J_USERNAME:-neo4j}" -p "$NEO4J_PASSWORD" < backend/db/002-seed.cypher
```
It takes about a minute or two.

I'd run the seed by hand rather than from `neo4j-init`. That way compose doesn't re-run a heavy import on every `up`.

## 5. Add posters + descriptions from TMDB
MovieLens has no images or descriptions. `links.csv` maps each movie to a TMDB id, so fetch the missing metadata once and load it into Neo4j.

Get an API key from https://www.themoviedb.org/settings/api, then run:
```bash
export TMDB_API_KEY=your_v3_key          # or: export TMDB_READ_ACCESS_TOKEN=your_v4_token
python3 backend/db/fetch_tmdb.py \
  --links backend/db/data/links.csv \
  --out   backend/db/data/tmdb_movies.csv
```
This writes `tmdb_movies.csv` with `tmdbId,imdbId,title,releaseDate,runtime,posterUrl,backdropUrl,overview,voteAverage,voteCount`. It is safe to re-run; add `--resume` to skip ids that are already in the output file.

Now set the ids and the extra movie properties:
```bash
set -a; source .env; set +a
docker exec -i neo4j-db cypher-shell -u "${NEO4J_USERNAME:-neo4j}" -p "$NEO4J_PASSWORD" < backend/db/003-enrich.cypher
```
`003-enrich.cypher` sets `m.imdbId`, `m.tmdbId`, `m.description`, `m.posterUrl`, `m.backdropUrl`, `m.releaseDate`, `m.runtime`, `m.tmdbVoteAverage` and `m.tmdbVoteCount`. Run it after `002-seed.cypher`.

If `backend/db/data` is owned by the Neo4j container user, give it back to your user before running the script (and back to Neo4j afterwards if you want):
```bash
sudo chown -R $USER:$USER backend/db/data
```

## 6. Verify in Neo4j Browser
```cypher
MATCH (m:Movie) RETURN count(m);                              // ~9.7k
MATCH (u:User) RETURN count(u);                               // ~610
MATCH ()-[r:RATED]->() RETURN count(r);                       // ~100k
MATCH (m:Movie) WHERE m.posterUrl IS NOT NULL RETURN count(m); // most movies
MATCH (m:Movie) WHERE m.description IS NOT NULL RETURN count(m);
```
Then a look at the graph (always use `LIMIT`, because the full graph is too big to render):
```cypher
MATCH (u:User {id:'ml-1'})-[r:RATED]->(m:Movie)-[:IN_GENRE]->(g)
RETURN u, r, m, g LIMIT 25;
```

**Give the folder back to your user**
```bash
sudo chown -R $USER:$USER backend/db/data
```