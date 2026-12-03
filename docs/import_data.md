## 1. Download the dataset
From the repo root:
```bash
mkdir -p backend/db/data
cd backend/db
curl -LO https://files.grouplens.org/datasets/movielens/ml-latest-small.zip
unzip -j ml-latest-small.zip ml-latest-small/movies.csv ml-latest-small/ratings.csv -d data
rm ml-latest-small.zip
cd ../..
```
You'll have `backend/db/data/movies.csv` and `ratings.csv`: about 9.7k movies, 100k ratings and 610 users.

## 2. Let Neo4j read the CSVs
`LOAD CSV` can only read from Neo4j's import folder. In the `neo4j` service, replace the `neo4j_import` named volume with a bind mount:
```yaml
      - ./backend/db/data:/var/lib/neo4j/import
```
Remove `neo4j_import:` from the bottom `volumes:` list too. Then recreate the container. Your data is safe, because it's in `neo4j_data`:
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

## 5. Verify in Neo4j Browser
```cypher
MATCH (m:Movie) RETURN count(m);          // ~9.7k
MATCH (u:User) RETURN count(u);           // ~610
MATCH ()-[r:RATED]->() RETURN count(r);   // ~100k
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