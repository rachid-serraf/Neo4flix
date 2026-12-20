#!/usr/bin/env bash
set -euo pipefail

NEO4J_URI="${NEO4J_URI:-bolt://neo4j:7687}"
NEO4J_USERNAME="${NEO4J_USERNAME:-neo4j}"
NEO4J_PASSWORD="${NEO4J_PASSWORD:?NEO4J_PASSWORD is required}"
DATA_DIR="${DATA_DIR:-/db/data}"
DB_DIR="${DB_DIR:-/db}"
CYPHER_SHELL="${CYPHER_SHELL:-/var/lib/neo4j/bin/cypher-shell}"

TMDB_LANGUAGE="${TMDB_LANGUAGE:-en-US}"
TMDB_WORKERS="${TMDB_WORKERS:-6}"
DOWNLOAD_MOVIELENS="${DOWNLOAD_MOVIELENS:-true}"
TMDB_REFRESH="${TMDB_REFRESH:-false}"
TMDB_MARKER="${TMDB_MARKER:-tmdb-v2}"

MOVIELENS_URL="https://files.grouplens.org/datasets/movielens/ml-latest-small.zip"

log() {
  printf '[init] %s\n' "$*"
}

shell() {
  "$CYPHER_SHELL" -a "$NEO4J_URI" -u "$NEO4J_USERNAME" -p "$NEO4J_PASSWORD" "$@"
}

plain() {
  shell --format plain "$1"
}

run_file() {
  shell -f "$1"
}

marker() {
  plain "MATCH (m:Meta {id: '$1'}) RETURN count(m) AS c;" | tail -n 1 | tr -d '[:space:]'
}

mark() {
  shell "MERGE (:Meta {id: '$1'});" >/dev/null
}

wait_for_neo4j() {
  log "Waiting for Neo4j at $NEO4J_URI..."
  for _ in $(seq 1 90); do
    if shell "RETURN 1;" >/dev/null 2>&1; then
      log "Neo4j is ready."
      return 0
    fi
    sleep 2
  done
  log "ERROR: Neo4j did not become ready."
  exit 1
}

ensure_movielens_csvs() {
  mkdir -p "$DATA_DIR"
  if [[ -f "$DATA_DIR/movies.csv" && -f "$DATA_DIR/ratings.csv" && -f "$DATA_DIR/links.csv" ]]; then
    return 0
  fi
  if [[ "$DOWNLOAD_MOVIELENS" != "true" ]]; then
    log "ERROR: MovieLens CSVs are missing in $DATA_DIR and DOWNLOAD_MOVIELENS=false."
    exit 1
  fi

  log "Downloading MovieLens ml-latest-small..."
  local tmp
  tmp="$(mktemp -d)"
  curl -fsSL --retry 3 -o "$tmp/ml-latest-small.zip" "$MOVIELENS_URL"
  unzip -jo "$tmp/ml-latest-small.zip" \
    "ml-latest-small/movies.csv" \
    "ml-latest-small/ratings.csv" \
    "ml-latest-small/links.csv" \
    -d "$DATA_DIR" >/dev/null
  rm -rf "$tmp"
  chmod a+r "$DATA_DIR"/*.csv
}

fetch_tmdb_csv() {
  local args=()
  if [[ -s "$DATA_DIR/tmdb_movies.csv" && "$TMDB_REFRESH" != "true" ]]; then
    args+=(--resume)
  fi

  log "Fetching poster/backdrop/description metadata from TMDB..."
  local status=0
  python3 /bootstrap/fetch_tmdb.py \
    --links "$DATA_DIR/links.csv" \
    --out "$DATA_DIR/tmdb_movies.csv" \
    --language "$TMDB_LANGUAGE" \
    --workers "$TMDB_WORKERS" \
    "${args[@]}" || status=$?
  if [[ -s "$DATA_DIR/tmdb_movies.csv" ]]; then
    chmod a+r "$DATA_DIR/tmdb_movies.csv"
  fi
  return "$status"
}

main() {
  wait_for_neo4j

  log "Applying schema..."
  run_file "$DB_DIR/001-schema.cypher"

  if [[ "$(marker movie-ids-string)" != "1" ]]; then
    log "Normalizing movie ids to strings..."
    run_file "$DB_DIR/004-normalize-movie-ids.cypher"
    mark movie-ids-string
  fi

  if [[ "$(marker movielens)" == "1" ]]; then
    log "MovieLens data already imported; skipping."
  else
    ensure_movielens_csvs
    log "Importing movies, users and ratings (this can take a minute)..."
    run_file "$DB_DIR/002-seed.cypher"
    mark movielens
    log "MovieLens import complete."
  fi

  if [[ "$TMDB_REFRESH" == "true" ]]; then
    shell "MATCH (m:Meta) WHERE m.id IN ['tmdb', '$TMDB_MARKER'] DELETE m;" >/dev/null || true
  fi

  if [[ "$(marker "$TMDB_MARKER")" == "1" ]]; then
    log "TMDB posters/descriptions already imported; skipping."
  elif [[ -z "${TMDB_API_KEY:-}" && -z "${TMDB_READ_ACCESS_TOKEN:-}" ]]; then
    log "WARNING: TMDB_API_KEY is not set. Skipping posters/descriptions."
    log "         Add it to .env and run 'docker compose up' again."
  else
    local status=0
    fetch_tmdb_csv || status=$?
    if [[ -s "$DATA_DIR/tmdb_movies.csv" ]]; then
      log "Writing TMDB metadata to Movie nodes..."
      run_file "$DB_DIR/003-enrich.cypher"
      if [[ $status -eq 0 ]]; then
        mark "$TMDB_MARKER"
        log "TMDB import complete."
      else
        log "WARNING: some TMDB requests failed; run 'docker compose up' again to retry."
      fi
    else
      log "ERROR: TMDB enrichment CSV was not created."
      exit 1
    fi
  fi

  chmod -R a+rX "$DATA_DIR" || true
  log "Database initialization finished."
}

main "$@"
