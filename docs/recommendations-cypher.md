# Neo4flix Recommendations — Cypher & GDS Reference

Environment checked against the running stack:

- **Neo4j 5.26.34 (Community)**, GDS plugin **2.13.15**
- Actual schema used by the queries:
  - `(:User {id, username, email, role, ...})`
  - `(:Movie {id, title, releaseYear, releaseDate, description, posterUrl, ...})`
  - `(:Genre {name})`
  - `(:User)-[:RATED {value, timestamp}]->(:Movie)`
  - `(:User)-[:WATCHLIST {addedAt}]->(:Movie)`
  - `(:User)-[:FRIEND_WITH]->(:User)` (reserved)
  - `(:Movie)-[:IN_GENRE]->(:Genre)`
  - `(:Movie)-[:SAME_FRANCHISE]->(:Movie)` (symmetric, derived from `Movie.tmdbCollectionId`)
  - `(:Movie)-[:SEQUEL_OF]->(:Movie)` (admin-curated; `PREQUEL_OF` is stored as the mirrored inverse)
- Year filters target **`Movie.releaseYear`** (integer, indexed, populated for every movie), per the schema decision.
- GDS similarity uses **weighted COSINE** on `RATED.value`.

## Parameters used by every query

| Parameter | Type | Meaning | Recommended default |
|---|---|---|---|
| `$userId` | String | Authenticated user id (from JWT principal) | — |
| `$movieId` | String | Source movie id for "similar movies" | — |
| `$genre` | String or `null` | Case-insensitive genre filter; `null`/blank = no filter | `null` |
| `$yearFrom` | Integer or `null` | Inclusive lower bound on `Movie.releaseYear` | `null` |
| `$yearTo` | Integer or `null` | Inclusive upper bound on `Movie.releaseYear` | `null` |
| `$limit` | Integer | Maximum rows returned (clamp in service, e.g. 1–50) | `12` |
| `$minCommon` | Integer | Min common rated movies to consider a neighbour (Query A) | `3` |
| `$topK` | Integer | Max similar users kept per request (Query A) | `20` |
| `$minRating` | Float | Minimum neighbour rating to recommend | `3.5` |
| `$minRatings` | Integer | Minimum rating count for cold-start popularity (Query E) | `20` |
| `$m` | Float | Bayesian confidence threshold for cold-start ranking (Query E) | `50` |

> Always bind these as parameters (Spring `Neo4jClient().bindAll(...)` or `cypher-shell -P key=>value`). Never concatenate user input into Cypher.

All recommendation queries return the same projection:

```
movieId, title, year, genres, score
```

(`neighbours` is included for A/C, `sharedGenres`/`coRaters` for F.)

---

## A. Pure-Cypher collaborative filtering (user-based, cosine similarity)

**Purpose:** Find users with similar rating vectors (cosine similarity over commonly rated movies), keep the top-K neighbours, and recommend movies they rated highly that the target user has not rated. Weighted average by neighbour similarity.

**Parameters:** `$userId`, `$limit`, `$genre`, `$yearFrom`, `$yearTo`, `$minCommon`, `$topK`, `$minRating`.

**Output columns:** `movieId, title, year, genres, score, neighbours`.

```cypher
// Anchor on the target user (uses unique constraint on User.id)
MATCH (u:User {id: $userId})

// Compute the norm of the target user's rating vector once: sqrt(sum(value^2))
CALL {
  WITH u
  MATCH (u)-[r:RATED]->(:Movie)
  RETURN coalesce(sqrt(sum(r.value * r.value)), 0.0) AS userNorm
}

// Traverse to other users through shared movies.
// dot product = sum(r1.value * r2.value); common = number of shared movies
CALL {
  WITH u, userNorm
  MATCH (u)-[r1:RATED]->(m:Movie)<-[r2:RATED]-(other:User)
  WHERE other <> u
  WITH other, userNorm,
       sum(r1.value * r2.value) AS dot,
       count(DISTINCT m) AS common
  // Minimum overlap threshold prevents noisy near-zero similarities
  WHERE common >= $minCommon
  // Norm of the neighbour's vector
  MATCH (other)-[r3:RATED]->(:Movie)
  WITH other, userNorm, dot, common,
       sqrt(sum(r3.value * r3.value)) AS otherNorm
  // Cosine similarity in [0, 1] because ratings are positive
  RETURN other, dot / (userNorm * otherNorm) AS similarity, common
  // Top-K most similar users (bounded before the candidate expansion)
  ORDER BY similarity DESC, other.id ASC
  LIMIT $topK
}

// Expand neighbours' ratings into candidate movies
MATCH (other)-[r:RATED]->(rec:Movie)
WHERE r.value >= $minRating
  // Never recommend a movie the user already rated
  AND NOT EXISTS { MATCH (u)-[:RATED]->(rec) }
  // Optional genre filter (case-insensitive, unknown genre simply returns 0 rows)
  AND ($genre IS NULL OR trim($genre) = '' OR EXISTS {
        MATCH (rec)-[:IN_GENRE]->(fg:Genre)
        WHERE toLower(fg.name) = toLower(trim($genre))
      })
  // Optional release-year range filter
  AND ($yearFrom IS NULL OR rec.releaseYear >= $yearFrom)
  AND ($yearTo IS NULL OR rec.releaseYear <= $yearTo)

// Similarity-weighted average rating of the candidate
WITH rec,
     sum(similarity * r.value) / sum(similarity) AS score,
     count(DISTINCT other) AS neighbours
ORDER BY score DESC, rec.id ASC
LIMIT $limit

// Collect genres after the LIMIT so the aggregation is done on <= $limit rows
OPTIONAL MATCH (rec)-[:IN_GENRE]->(rg:Genre)
RETURN rec.id AS movieId, rec.title AS title, rec.releaseYear AS year,
       collect(DISTINCT rg.name) AS genres,
       round(score, 4) AS score,
       neighbours
ORDER BY score DESC, movieId ASC;
```

**How it works:**
1. `userNorm` is the L2 norm of the target user's ratings.
2. The second `CALL` finds every user sharing at least one movie, computes the dot product and overlap count, discards pairs below `$minCommon`, computes the neighbour norm, and returns cosine similarity.
3. `ORDER BY ... LIMIT $topK` bounds the neighbour set *before* expanding their ratings — this is what keeps the query cheap.
4. Candidates are filtered to rating ≥ `$minRating`, not already rated, optional genre/year filters.
5. `sum(similarity * r.value) / sum(similarity)` produces a similarity-weighted average in `[minRating, 5]`.
6. `LIMIT $limit` runs before the genre `OPTIONAL MATCH`, so genre collection only touches the final rows.

**Performance notes:**
- `User.id` and `Movie.id` uniqueness constraints provide index lookups; traversal uses adjacency stubs (no joins).
- The `$minCommon` threshold and `$topK` limit bound the expensive neighbour expansion; on MovieLens-small the target user has at most ~2.7k ratings, so this runs interactively.
- No cross-product over all users because the second `CALL` starts from the target user's own movies.
- If the user has 0 ratings the query returns **0 rows**; the service should fall back to Query E.

---

## B. Content-based recommendation (genres of movies rated ≥ 4)

**Purpose:** Build a genre affinity profile from movies the user rated 4–5 stars, then score unseen movies by how much of their genre makeup matches that profile, normalized by the candidate's number of genres (so a 10-genre movie does not win by sheer genre count).

**Parameters:** `$userId`, `$limit`, `$genre`, `$yearFrom`, `$yearTo`.

**Output columns:** `movieId, title, year, genres, score`.

```cypher
// Only liked movies (>= 4 stars) contribute to the profile
MATCH (u:User {id: $userId})-[r:RATED]->(:Movie)-[:IN_GENRE]->(g:Genre)
WHERE r.value >= 4

// Genre affinity: rating headroom above neutral (3.0), summed per genre
// 4 stars -> 1.0, 5 stars -> 2.0
WITH u, g, sum(r.value - 3.0) AS affinity

// Traverse to unseen candidate movies sharing those genres
MATCH (g)<-[:IN_GENRE]-(rec:Movie)
WHERE NOT EXISTS { MATCH (u)-[:RATED]->(rec) }
  // Optional genre filter
  AND ($genre IS NULL OR trim($genre) = '' OR EXISTS {
        MATCH (rec)-[:IN_GENRE]->(fg:Genre)
        WHERE toLower(fg.name) = toLower(trim($genre))
      })
  // Optional year range filter
  AND ($yearFrom IS NULL OR rec.releaseYear >= $yearFrom)
  AND ($yearTo IS NULL OR rec.releaseYear <= $yearTo)

// Sum affinity of every shared genre for the candidate
WITH rec, sum(affinity) AS rawScore

// Gather candidate genres; divide by genre count to normalize breadth
OPTIONAL MATCH (rec)-[:IN_GENRE]->(rg:Genre)
WITH rec, rawScore, collect(DISTINCT rg.name) AS genres
WITH rec, genres, rawScore / size(genres) AS score
ORDER BY score DESC, rec.id ASC
LIMIT $limit

RETURN rec.id AS movieId, rec.title AS title, rec.releaseYear AS year,
       genres,
       round(score, 4) AS score
ORDER BY score DESC, movieId ASC;
```

**How it works:** A user who rated many Sci-Fi/Thriller movies 5★ gets high affinity on those genres. Candidate score = `sum(genre affinity) / candidate genre count`. Genre list is returned as a plain string array.

**Performance notes:**
- Starts from the user's liked movies, which is tiny compared to the whole catalog.
- `Movie.releaseYear` range predicate can use `movie_year`; genre lookup is through adjacency.
- `LIMIT $limit` is applied before the final `RETURN`; genre collection happens once per candidate.
- Unknown `$genre` returns **0 rows** (safe, no error).
- User with no ratings ≥ 4 returns **0 rows** → fall back to Query E.

---

## C. GDS collaborative filtering (graph projection + `gds.nodeSimilarity`, weighted cosine)

**Purpose:** Precompute user–user similarity once with GDS (instead of recomputing cosine on every request), persisting `(:User)-[:SIMILAR_TO {score}]->(:User)`. The recommendation query then traverses the precomputed graph in O(topK) per user.

> Verified signature for **GDS 2.13.x**: `gds.graph.project(graphName, nodeProjection, relationshipProjection, configuration)` and `gds.nodeSimilarity.write(graphName, configuration)` with `writeRelationshipType`, `writeProperty`, `similarityMetric`, `relationshipWeightProperty`, `topK`, `similarityCutoff`, `degreeCutoff`.
>
> Note: the relationship property must be declared via the configuration map `{relationshipProperties: ...}`; putting `properties` in the relationship projection *and* in the configuration map raises `Incompatible relationship projection and relationship property specification`.

### C.1 Project → write → drop

```cypher
// Remove the previous in-memory projection if it exists (idempotent re-runs)
CALL gds.graph.exists('neo4flix-cf') YIELD exists
WITH exists WHERE exists
CALL gds.graph.drop('neo4flix-cf') YIELD graphName
RETURN graphName;

// Project a bipartite User-Movie graph; RATED carries numeric weight "value"
CALL gds.graph.project(
  'neo4flix-cf',
  {User: {label: 'User'}, Movie: {label: 'Movie'}},
  {RATED: {type: 'RATED', orientation: 'NATURAL'}},
  {relationshipProperties: {value: {property: 'value', defaultValue: 1.0}}}
) YIELD graphName, nodeCount, relationshipCount
RETURN graphName, nodeCount, relationshipCount;

// Remove stale similarity edges before rewriting (write mode adds, never replaces)
MATCH ()-[s:SIMILAR_TO]->() DELETE s;

// Compute weighted cosine user-user similarity and write SIMILAR_TO with property score.
// topK=20 keeps only the 20 most similar users per node; degreeCutoff=2 ignores users with <2 ratings.
CALL gds.nodeSimilarity.write('neo4flix-cf', {
  writeRelationshipType: 'SIMILAR_TO',
  writeProperty: 'score',
  similarityMetric: 'COSINE',
  relationshipWeightProperty: 'value',
  topK: 20,
  similarityCutoff: 0.1,
  degreeCutoff: 2
}) YIELD nodesCompared, relationshipsWritten, similarityDistribution
RETURN nodesCompared, relationshipsWritten, similarityDistribution;

// Release the in-memory projection (the written SIMILAR_TO relationships stay in the DB)
CALL gds.graph.drop('neo4flix-cf') YIELD graphName
RETURN graphName;
```

**Expected on the seeded dataset:** `nodeCount = 10358`, `relationshipCount = 100840`, `nodesCompared = 611`, `relationshipsWritten = 11824`. Re-run after meaningful rating activity (e.g. scheduled job or admin trigger). The write is directed; because `topK` is symmetric on this dataset many pairs exist both ways — the recommendation query uses outgoing `[s:SIMILAR_TO]` from the user, which is sufficient.

**Run once via cypher-shell:**

```bash
docker exec -i neo4j-db cypher-shell -u "$NEO4J_USERNAME" -p "$NEO4J_PASSWORD" -f /dev/stdin < gds-refresh.cypher
```

**Performance notes:** projection is a one-time memory load; `gds.nodeSimilarity` is O(n³) in the number of users with degree ≥ `degreeCutoff`, but with 611 compared users it completes in seconds and writes a bounded number of edges (≤ topK per node). Request-time reads then avoid the algorithm entirely.

### C.2 Recommendation using precomputed `SIMILAR_TO`

**Parameters:** `$userId`, `$limit`, `$genre`, `$yearFrom`, `$yearTo`. `$minRating` optional (hard-coded 3.5 below).

**Output columns:** `movieId, title, year, genres, score, neighbours`.

```cypher
// Follow precomputed similar users and their ratings
MATCH (u:User {id: $userId})-[s:SIMILAR_TO]->(other:User)-[r:RATED]->(rec:Movie)
WHERE NOT EXISTS { MATCH (u)-[:RATED]->(rec) }
  AND r.value >= 3.5
  // Optional genre filter
  AND ($genre IS NULL OR trim($genre) = '' OR EXISTS {
        MATCH (rec)-[:IN_GENRE]->(fg:Genre)
        WHERE toLower(fg.name) = toLower(trim($genre))
      })
  // Optional year range filter
  AND ($yearFrom IS NULL OR rec.releaseYear >= $yearFrom)
  AND ($yearTo IS NULL OR rec.releaseYear <= $yearTo)
// Similarity-weighted average rating across neighbours
WITH rec,
     sum(s.score * r.value) / sum(s.score) AS score,
     count(DISTINCT other) AS neighbours
ORDER BY score DESC, rec.id ASC
LIMIT $limit
// Genre list after the limit
OPTIONAL MATCH (rec)-[:IN_GENRE]->(rg:Genre)
RETURN rec.id AS movieId, rec.title AS title, rec.releaseYear AS year,
       collect(DISTINCT rg.name) AS genres,
       round(score, 4) AS score,
       neighbours
ORDER BY score DESC, movieId ASC;
```

**How it works:** Traverses the persisted similarity edges instead of recomputing cosine; weights each neighbour's rating by `s.score`, excludes already-rated movies, applies optional filters, and returns the top `$limit`.

**Performance notes:**
- User lookup uses `user_id` constraint; `SIMILAR_TO` is bounded at ≤ 20 outgoing edges per user, so expansion is tiny.
- No GDS call at request time. If `SIMILAR_TO` was never generated, this query returns **0 rows** → fall back to Query A or E.
- New users (degree 1, no `SIMILAR_TO` edges) yield 0 rows → use Query E.

---

## D. Hybrid query (collaborative 0.7 + content 0.3, normalized)

**Purpose:** Combine the collaborative signal (precomputed GDS `SIMILAR_TO`) with the content-based signal (shared genres from liked movies). Each branch produces raw scores; scores are min–max normalized to `[0,1]` across the candidate set (by dividing by the max), then combined with weights **0.7** (collaborative) and **0.3** (content). If a candidate exists only in one branch, that branch's normalized score is used (for a user with few ratings, where the collaborative branch is empty, content drives results; if content is empty, collaborative drives results).

**Parameters:** `$userId`, `$limit`, `$genre`, `$yearFrom`, `$yearTo`.

**Output columns:** `movieId, title, year, genres, score`.

```cypher
// --- Branch 1: collaborative from precomputed SIMILAR_TO ---
CALL {
  MATCH (u:User {id: $userId})-[s:SIMILAR_TO]->(other:User)-[r:RATED]->(rec:Movie)
  WHERE NOT EXISTS { MATCH (u)-[:RATED]->(rec) }
    AND r.value >= 3.5
    AND ($genre IS NULL OR trim($genre) = '' OR EXISTS {
          MATCH (rec)-[:IN_GENRE]->(fg:Genre)
          WHERE toLower(fg.name) = toLower(trim($genre))
        })
    AND ($yearFrom IS NULL OR rec.releaseYear >= $yearFrom)
    AND ($yearTo IS NULL OR rec.releaseYear <= $yearTo)
  WITH rec,
       sum(s.score * r.value) / sum(s.score) AS collab
  RETURN rec, collab, 0.0 AS content

  UNION ALL

  // --- Branch 2: content-based from liked genres ---
  MATCH (u:User {id: $userId})-[r:RATED]->(liked:Movie)-[:IN_GENRE]->(g:Genre)<-[:IN_GENRE]-(rec:Movie)
  WHERE r.value >= 4
    AND rec <> liked
    AND NOT EXISTS { MATCH (u)-[:RATED]->(rec) }
    AND ($genre IS NULL OR trim($genre) = '' OR EXISTS {
          MATCH (rec)-[:IN_GENRE]->(fg:Genre)
          WHERE toLower(fg.name) = toLower(trim($genre))
        })
    AND ($yearFrom IS NULL OR rec.releaseYear >= $yearFrom)
    AND ($yearTo IS NULL OR rec.releaseYear <= $yearTo)
  WITH rec, sum(r.value - 3.0) AS content
  RETURN rec, 0.0 AS collab, content
}

// Merge both signals per movie
WITH rec, sum(collab) AS collabRaw, sum(content) AS contentRaw

// Normalize each signal against the max score in the candidate set
WITH collect({rec: rec, c: collabRaw, b: contentRaw}) AS rows,
     max(collabRaw) AS maxC,
     max(contentRaw) AS maxB
UNWIND rows AS row
WITH row.rec AS rec,
     row.c AS collabRaw, row.b AS contentRaw,
     row.c / CASE WHEN maxC > 0 THEN maxC ELSE 1.0 END AS normC,
     row.b / CASE WHEN maxB > 0 THEN maxB ELSE 1.0 END AS normB,
     row.c > 0 AS hasC, row.b > 0 AS hasB

// Weighted blend: 0.7 collaborative + 0.3 content; single-branch candidates keep their score
WITH rec,
     CASE
       WHEN hasC AND hasB THEN 0.7 * normC + 0.3 * normB
       WHEN hasC THEN normC
       ELSE normB
     END AS score
ORDER BY score DESC, rec.id ASC
LIMIT $limit

// Genre list after the limit
OPTIONAL MATCH (rec)-[:IN_GENRE]->(rg:Genre)
RETURN rec.id AS movieId, rec.title AS title, rec.releaseYear AS year,
       collect(rg.name) AS genres,
       round(score, 4) AS score
ORDER BY score DESC, movieId ASC;
```

**How it works:**
- `CALL { ... UNION ALL ... }` runs both branches inside one query and yields a single stream of `(rec, collab, content)` rows.
- `sum()` over each column merges duplicate movies coming from the same/different branches.
- `max()` + division normalizes each signal to `[0,1]`; weights are the requested 0.7 / 0.3.
- The `CASE` handles missing-signal cases so cold-ish users still get results.

**Performance notes:** collaborative branch reads at most `topK` edges per similar user; content branch starts from the user's liked movies. For an empty graph / brand-new user both branches yield 0 rows → use Query E. Watch out that normalizing by `max` makes the top candidate score `1.0` whenever both branches have candidates; that's expected. If you change the weighting strategy later (e.g. popularity prior), keep it in the service layer rather than Cypher.

**Tested:** with `$userId = 'ml-414'` returned e.g. `Stunt Man, The` (0.947), `Love Exposure` (0.9221), `Wild at Heart` (0.8948). With `$userId = 'ml-1'` (few ratings) it still returned results via the content branch (e.g. `Baraka` 1.0).

---

## E. Cold-start fallback (top movies by Bayesian-adjusted rating, minimum rating count)

**Purpose:** For new/unrated users (or to backfill a short recommendation list), return the best-rated movies with at least `$minRatings` ratings, excluding anything the user already rated. Supports the same genre/year filters. Ranking uses a Bayesian-adjusted rating so a movie with a handful of high ratings cannot outrank a well-established movie with a much larger rating count.

**Parameters:** `$userId`, `$limit`, `$genre`, `$yearFrom`, `$yearTo`, `$minRatings`, `$m`.

**Output columns:** `movieId, title, year, genres, score, ratingCount`.

```cypher
// Catalog-wide average rating C, computed once
MATCH (:User)-[cr:RATED]->(:Movie)
WITH avg(cr.value) AS catalogAverage

// Candidate movies (optionally filtered)
MATCH (m:Movie)
WHERE m.releaseYear IS NOT NULL
  AND ($genre IS NULL OR trim($genre) = '' OR EXISTS {
        MATCH (m)-[:IN_GENRE]->(fg:Genre)
        WHERE toLower(fg.name) = toLower(trim($genre))
      })
  AND ($yearFrom IS NULL OR m.releaseYear >= $yearFrom)
  AND ($yearTo IS NULL OR m.releaseYear <= $yearTo)
  // Exclude movies the current user already rated (a non-existent user matches nothing)
  AND NOT EXISTS { MATCH (:User {id: $userId})-[:RATED]->(m) }

// Aggregate user ratings; count distinct users as the confidence signal v
OPTIONAL MATCH (u:User)-[r:RATED]->(m)
WITH m, catalogAverage,
     avg(r.value) AS avgUserRating,
     count(DISTINCT u) AS ratingCount
// Require a minimum number of ratings to avoid 5.0-from-one-vote artifacts
WHERE ratingCount >= $minRatings

// Bayesian-adjusted rating: WR = v/(v+m) * R + m/(v+m) * C
WITH m, avgUserRating, ratingCount,
     (toFloat(ratingCount) / (ratingCount + $m)) * avgUserRating
     + ($m / (ratingCount + $m)) * catalogAverage AS weightedRating

// Collect genres, then rank
OPTIONAL MATCH (m)-[:IN_GENRE]->(g:Genre)
WITH m, weightedRating, ratingCount, collect(g.name) AS genres
ORDER BY weightedRating DESC, ratingCount DESC, m.id ASC
LIMIT $limit

RETURN m.id AS movieId, m.title AS title, m.releaseYear AS year,
       genres,
       round(weightedRating, 4) AS score,
       ratingCount
ORDER BY score DESC, ratingCount DESC, movieId ASC;
```

**How it works:** Computes the catalog mean `C` from all `RATED` relationships, then blends each movie's average `R` with `C` using the vote count `v` and confidence threshold `$m`: `WR = v/(v+m) * R + m/(v+m) * C`. A movie with few ratings is pulled strongly toward the catalog average, while a movie with many ratings keeps its own average. Ties break by `ratingCount`, then deterministic `m.id`. Handles an unknown `$userId` safely (the `NOT EXISTS` subquery is a no-op), unknown genre (0 rows), and single-rating movies are excluded when `$minRatings > 1`.

**Performance notes:** The catalog-average `MATCH` scans `RATED` once per request before candidates are expanded. `OPTIONAL MATCH` + aggregation then scans `RATED` relationships for each candidate; because the candidate pool is filtered by year/genre first, the working set is small. On the full catalog with `$minRatings = 20` the query returns 5,38x candidates and `LIMIT $limit` bounds the output. A `Movie.releaseYear` index helps when `$yearFrom/$yearTo` are supplied, but the main filter is the aggregate `WHERE ratingCount >= $minRatings`; keep `$minRatings` around 20 (MovieLens-small has dense ratings). If recommended for very large datasets, materialize `m.avgUserRating` / `m.ratingCount` and the catalog average during seeding.

---

## F. "Similar movies" for a given movie (shared genres + co-rated by same users)

**Purpose:** Given `$movieId`, return movies that share genres with it and/or were rated by the same users. Score = **0.7 × genre overlap ratio + 0.3 × normalized co-rating score**, where:

- `genreScore = |shared genres| / |source movie genres|`
- `coScore = (sum of ratings by users who rated both) / (coRaters × 5.0)`

This is the query the movie microservice uses for a related-movies section on movie details.

**Parameters:** `$movieId`, `$limit`, `$genre`, `$yearFrom`, `$yearTo`.

**Output columns:** `movieId, title, year, genres, score, sharedGenres, coRaters`.

```cypher
// Anchor on the source movie (unique constraint on Movie.id)
MATCH (src:Movie {id: $movieId})

// Source genres; unknown movie stops here and returns 0 rows
OPTIONAL MATCH (src)-[:IN_GENRE]->(g:Genre)
WITH src, collect(DISTINCT g.name) AS srcGenres

// Candidate movies with optional filters
MATCH (rec:Movie)
WHERE rec <> src
  AND ($genre IS NULL OR trim($genre) = '' OR EXISTS {
        MATCH (rec)-[:IN_GENRE]->(fg:Genre)
        WHERE toLower(fg.name) = toLower(trim($genre))
      })
  AND ($yearFrom IS NULL OR rec.releaseYear >= $yearFrom)
  AND ($yearTo IS NULL OR rec.releaseYear <= $yearTo)

// Candidate genres; keep only movies with at least one shared genre
OPTIONAL MATCH (rec)-[:IN_GENRE]->(rg:Genre)
WITH src, rec, srcGenres, collect(DISTINCT rg.name) AS recGenres
WITH src, rec, srcGenres, recGenres, [x IN recGenres WHERE x IN srcGenres] AS shared
WHERE size(shared) > 0

// Co-raters: users who rated both src and rec; use rr IS NOT NULL to count only overlaps
OPTIONAL MATCH (u:User)-[:RATED]->(src)
OPTIONAL MATCH (u)-[rr:RATED]->(rec)
WITH src, rec, srcGenres, recGenres, shared,
     count(DISTINCT CASE WHEN rr IS NOT NULL THEN u END) AS coRaters,
     coalesce(sum(CASE WHEN rr IS NOT NULL THEN rr.value END), 0.0) AS coRatingSum

// Blend: 0.7 normalized genre overlap + 0.3 normalized average co-rating
WITH rec, recGenres, shared, coRaters,
     0.7 * toFloat(size(shared)) / CASE WHEN size(srcGenres) = 0 THEN 1.0 ELSE size(srcGenres) END
     + 0.3 * CASE WHEN coRaters = 0 THEN 0.0 ELSE coRatingSum / (coRaters * 5.0) END AS score
ORDER BY score DESC, rec.id ASC
LIMIT $limit

RETURN rec.id AS movieId, rec.title AS title, rec.releaseYear AS year,
       recGenres AS genres,
       round(score, 4) AS score,
       size(shared) AS sharedGenres,
       coRaters
ORDER BY score DESC, movieId ASC;
```

**How it works:**
1. Gets the source movie's genres.
2. Expands to all other movies with optional filters.
3. Intersects genre lists; drops movies with no shared genre (so a movie with only a single genre still works; a movie with no genres yields 0 rows).
4. Counts distinct users who rated both and sums the candidate's ratings from those users (`rr IS NOT NULL` prevents counting non-overlap ratings or nulls).
5. Blends normalized genre overlap (0.7) and normalized co-rating (0.3).

**Performance notes:** co-rating uses the adjacency of `src` (a medium-degree movie in MovieLens-small), and the genre filter restricts candidates early. `LIMIT $limit` bounds the final rows. Deterministic tie-break `rec.id`. For high-traffic details pages, consider materializing movie–movie similarity with GDS node similarity over movie nodes, but this query is fine at current scale.

**Tested:** `$movieId = '1'` (Toy Story) → `Asterix and the Vikings` (1.0, 5 shared genres, 1 co-rater), `Toy Story 3` (0.9489, 5 shared, 44 co-raters), `Shrek` (0.9409, 5 shared, 102). Unknown movie id → 0 rows.

---

## G. Optional filters and edge-case handling (summary)

Every recommendation query uses the same two filter patterns:

```cypher
// Genre filter: case-insensitive exact genre name match; blank/null means no filter
AND ($genre IS NULL OR trim($genre) = '' OR EXISTS {
      MATCH (rec)-[:IN_GENRE]->(fg:Genre)
      WHERE toLower(fg.name) = toLower(trim($genre))
    })

// Release-year range filter (integer Movie.releaseYear; null means unbounded)
AND ($yearFrom IS NULL OR rec.releaseYear >= $yearFrom)
AND ($yearTo IS NULL OR rec.releaseYear <= $yearTo)
```

**Edge cases and behavior**

| Case | Behavior | Handling in service |
|---|---|---|
| New user, 0 ratings | Queries A/B/C/D return 0 rows; Query E returns popular movies (and excludes nothing) | Call D/A, if empty or `< $limit` backfill with E |
| User with 1–2 ratings | A may return 0 rows if `common < $minCommon`; B returns content results; D content branch still works | Same fallback; optionally lower `$minCommon` to 1 for sparse users |
| Movie with a single rating (e.g. `103755`) | F still returns genre-based neighbors (`coRaters = 1`); E excludes it if `$minRatings > 1` | Keep `$minRatings >= 20` |
| Unknown genre (`"NoSuchGenre"`, `<script>...`) | Returns 0 rows, no error; parameter binding prevents injection | Normalize/trim input; optional UI validation against `MovieService.genres()` |
| Unknown movie id in F | Returns 0 rows | Service returns 404 or empty list |
| Unknown user id in A/B/C/D/E | Returns 0 rows for A/B/C/D; E works with any `$userId` (nothing to exclude) | If auth principal is unknown, return E or 401 |
| Empty results | 0 rows (not null) | Show Angular empty state |
| Invalid/negative year range | 0 rows (no movie satisfies), no error | Validate `$yearFrom <= $yearTo`, clamp `$limit` 1–50 |
| Malicious input | All values are bound parameters, never string-concatenated | Enforce validation (`@Size`, `@Min/@Max`) in controller |
| Already-rated movies | Always excluded via `NOT EXISTS { MATCH (u)-[:RATED]->(rec) }` | — |
| Missing/`null` rating value | `RATED.value` is required on seeded and API-created ratings; GDS projection uses `defaultValue: 1.0` defensively | Keep validation at rating-service |

---

## H. Setup script (idempotent constraints and indexes)

Matches the actual schema (`Movie.releaseYear`, existing `001-schema.cypher`) and is safe to re-run:

```cypher
// Uniqueness constraints back the id lookups used by every query
CREATE CONSTRAINT user_id       IF NOT EXISTS FOR (u:User)  REQUIRE u.id IS UNIQUE;
CREATE CONSTRAINT user_email    IF NOT EXISTS FOR (u:User)  REQUIRE u.email IS UNIQUE;
CREATE CONSTRAINT user_username IF NOT EXISTS FOR (u:User)  REQUIRE u.username IS UNIQUE;
CREATE CONSTRAINT movie_id      IF NOT EXISTS FOR (m:Movie) REQUIRE m.id IS UNIQUE;
CREATE CONSTRAINT genre_name    IF NOT EXISTS FOR (g:Genre) REQUIRE g.name IS UNIQUE;

// Title index backs movie search
CREATE INDEX movie_title   IF NOT EXISTS FOR (m:Movie) ON (m.title);

// Release-year index backs $yearFrom / $yearTo filters (spec's "Movie.year")
CREATE INDEX movie_year    IF NOT EXISTS FOR (m:Movie) ON (m.releaseYear);

// Optional external id indexes already used by TMDB enrichment and movie lookup
CREATE INDEX movie_tmdb    IF NOT EXISTS FOR (m:Movie) ON (m.tmdbId);
CREATE INDEX movie_imdb    IF NOT EXISTS FOR (m:Movie) ON (m.imdbId);
```

Run once (idempotent, so re-running never fails):

```bash
docker exec -i neo4j-db cypher-shell -u "$NEO4J_USERNAME" -p "$NEO4J_PASSWORD" -f /dev/stdin < setup-cypher.cypher
```

For the GDS pipeline, use the project / write / drop block in **C.1** as a separate refresh script (run after seeding and periodically after rating changes). Ensure `NEO4J_PLUGINS='["apoc","graph-data-science"]'` and the `gds.*` unrestricted procedure settings are present in `docker-compose.yml` (already configured).

---

## I. Verification queries (run in Neo4j Browser)

```cypher
// 1. Schema present
SHOW CONSTRAINTS YIELD name, type;
SHOW INDEXES YIELD name, type, entityType, labelsOrTypes, properties;

// 2. Data shape: users, movies, ratings, genre links
MATCH (u:User) RETURN count(u) AS users;
MATCH (m:Movie) RETURN count(m) AS movies;
MATCH ()-[r:RATED]->() RETURN count(r) AS ratings,
       min(r.value) AS minRating, max(r.value) AS maxRating,
       count(r.timestamp) AS withTimestamp;

// 3. Every RATED has a valid value and timestamp (should be 0)
MATCH ()-[r:RATED]->()
WHERE r.value IS NULL OR r.timestamp IS NULL
RETURN count(r) AS invalidRatings;

// 4. GDS similarity result shape (after C.1)
MATCH ()-[s:SIMILAR_TO]->() RETURN count(s) AS similarPairs,
       min(s.score) AS minScore, max(s.score) AS maxScore, avg(s.score) AS avgScore;

// 5. One user's top similar neighbours (sanity: same-ish taste)
MATCH (u:User {id: 'ml-1'})-[s:SIMILAR_TO]->(v)
RETURN v.id AS similarUser, round(s.score, 4) AS score
ORDER BY s.score DESC LIMIT 10;

// 6. Run query A for a known active user and eyeball scores
// (paste query A with: userId='ml-414', genre=null, yearFrom=null, yearTo=null,
//  limit=5, minCommon=3, topK=20, minRating=3.5)
// Expect high-rated unseen movies, score <= 5, with genres arrays.

// 7. Verify already-rated movies are never returned by A/C/D
MATCH (u:User {id: 'ml-414'})-[:RATED]->(m:Movie)
WITH collect(m.id) AS ratedIds
// ... substitute the list into the recommendation result and check intersection is empty
RETURN size(ratedIds) AS ratedCount;

// 8. Filters work: genre + year window on query B
// B with genre='Sci-Fi', yearFrom=2000, yearTo=2010 → every row must contain Sci-Fi and 2000 <= year <= 2010.

// 9. Unknown genre returns zero rows (no error)
// B with genre='DoesNotExist' → 0 rows.

// 10. Cold-start fallback E
// E with userId='ghost', minRatings=20, limit=5 → movies with ratingCount >= 20 and highest avg.

// 11. Similar movies F
// F with movieId='1', limit=5 → all rows share >= 1 genre with Toy Story; sharedGenres > 0.

// 12. Single-rating movie edge case
MATCH (m:Movie {id: '103755'}) OPTIONAL MATCH ()-[r:RATED]->(m)
RETURN m.title AS title, count(r) AS ratingCount;

// 13. Empty-result edge case: user with only low ratings
MATCH (u:User {id: 'ml-2'})-[:RATED]->(m) RETURN count(m) AS ratings;
```

**Interpreting results:** scores from A/C are weighted average ratings in `[3.5, 5]`; B scores are genre-affinity per genre (higher for users with many high ratings); D scores are normalized apples-to-apples in `[0,1]`; E scores are average ratings; F scores are in `[0,1]`. All queries include a deterministic tie-break (`movieId ASC`) so repeated calls return stable ordering.

---

## Service integration notes (how the Cypher maps to endpoints)

- `recommendation-service` (`GET /recommendations?genre=&yearFrom=&yearTo=&limit=`): call **D** (hybrid). If the result is empty or shorter than `$limit`, append rows from **E** (cold-start) that are not already in the list (dedupe by `movieId`). For robustness when GDS `SIMILAR_TO` edges are absent, fall back to **A** for the collaborative branch (or simply rely on D's content branch + E).
- `movie-service` (`GET /movies/{id}/similar`): call **F** with `$movieId` and the same filter params.
- All queries are read-only, parameterized, and already return the four required fields plus `genres` and `score`; extra columns map cleanly to an extension of the existing `MovieResponse` DTO.
- Refresh the GDS `SIMILAR_TO` edges with the block in **C.1** after seeding and on a schedule after enough new ratings arrive (the static MovieLens user base plus new real users).
