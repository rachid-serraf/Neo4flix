#!/usr/bin/env python3
"""Build a TMDB enrichment CSV for the MovieLens catalog.

Reads ``links.csv`` (movieId, imdbId, tmdbId) and writes ``tmdb_movies.csv``
with the poster, backdrop, overview and a few extras. Afterwards run
``003-enrich.cypher`` to load the CSV into Neo4j.

Requirements: TMDB API key (v3) or read access token (v4).

    export TMDB_API_KEY=your_v3_key
    python3 backend/db/fetch_tmdb.py \
        --links backend/db/data/links.csv \
        --out   backend/db/data/tmdb_movies.csv

The script is safe to re-run. Use ``--resume`` to reuse rows already present
in the output file and only fetch the missing ones.
"""

from __future__ import annotations

import argparse
import csv
import json
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

API_URL = "https://api.themoviedb.org/3/movie/{tmdb_id}"
POSTER_BASE = "https://image.tmdb.org/t/p/w500"
BACKDROP_BASE = "https://image.tmdb.org/t/p/w1280"

FIELDS = [
    "tmdbId",
    "imdbId",
    "title",
    "releaseDate",
    "runtime",
    "posterUrl",
    "backdropUrl",
    "overview",
    "voteAverage",
    "voteCount",
    "collectionId",
    "collectionName",
]


def fetch_movie(tmdb_id: str, api_key: str | None, token: str | None, language: str) -> dict | None:
    params = {"language": language}
    if api_key:
        params["api_key"] = api_key

    url = f"{API_URL.format(tmdb_id=tmdb_id)}?{urllib.parse.urlencode(params)}"
    headers = {"Accept": "application/json"}
    if token:
        headers["Authorization"] = f"Bearer {token}"

    request = urllib.request.Request(url, headers=headers)

    for attempt in range(6):
        try:
            with urllib.request.urlopen(request, timeout=25) as response:
                return json.load(response)
        except urllib.error.HTTPError as exc:
            if exc.code == 404:
                return None
            if exc.code == 429:
                retry_after = float(exc.headers.get("Retry-After", "1"))
                time.sleep(max(retry_after, 1))
                continue
            if 500 <= exc.code < 600:
                time.sleep(2 ** attempt)
                continue
            raise
        except (urllib.error.URLError, TimeoutError):
            time.sleep(2 ** attempt)

    raise RuntimeError(f"TMDB request failed after retries for id {tmdb_id}")


def to_row(tmdb_id: str, imdb_id: str, movie: dict | None) -> dict:
    if not movie:
        return {
            "tmdbId": tmdb_id,
            "imdbId": imdb_id,
            "title": "",
            "releaseDate": "",
            "runtime": "",
            "posterUrl": "",
            "backdropUrl": "",
            "overview": "",
            "voteAverage": "",
            "voteCount": "",
            "collectionId": "",
            "collectionName": "",
        }

    poster_path = movie.get("poster_path") or ""
    backdrop_path = movie.get("backdrop_path") or ""
    overview = (movie.get("overview") or "").replace("\r", " ").replace("\n", " ").strip()
    collection = movie.get("belongs_to_collection") or {}

    return {
        "tmdbId": tmdb_id,
        "imdbId": movie.get("imdb_id") or imdb_id,
        "title": movie.get("title") or "",
        "releaseDate": movie.get("release_date") or "",
        "runtime": movie.get("runtime") if movie.get("runtime") is not None else "",
        "posterUrl": f"{POSTER_BASE}{poster_path}" if poster_path else "",
        "backdropUrl": f"{BACKDROP_BASE}{backdrop_path}" if backdrop_path else "",
        "overview": overview,
        "voteAverage": movie.get("vote_average") if movie.get("vote_average") is not None else "",
        "voteCount": movie.get("vote_count") if movie.get("vote_count") is not None else "",
        "collectionId": collection.get("id") if collection else "",
        "collectionName": (collection.get("name") or "").replace("\r", " ").replace("\n", " ").strip(),
    }


def read_existing(path: Path) -> dict[str, dict]:
    if not path.exists():
        return {}
    with path.open(newline="", encoding="utf-8") as handle:
        reader = csv.DictReader(handle)
        if not reader.fieldnames or not set(FIELDS).issubset(reader.fieldnames):
            return {}
        return {row["tmdbId"]: row for row in reader if row.get("tmdbId")}


def read_links(path: Path) -> list[tuple[str, str]]:
    links: list[tuple[str, str]] = []
    seen: set[str] = set()
    with path.open(newline="", encoding="utf-8") as handle:
        for row in csv.DictReader(handle):
            tmdb_id = (row.get("tmdbId") or "").strip()
            if not tmdb_id or tmdb_id in seen:
                continue
            seen.add(tmdb_id)
            links.append((tmdb_id, (row.get("imdbId") or "").strip()))
    return links


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--links", type=Path, required=True, help="MovieLens links.csv")
    parser.add_argument("--out", type=Path, required=True, help="Output CSV for Neo4j")
    parser.add_argument("--language", default="en-US", help="TMDB language tag (default: en-US)")
    parser.add_argument("--workers", type=int, default=6, help="Parallel requests (default: 6)")
    parser.add_argument("--resume", action="store_true", help="Keep ids already present in --out")
    args = parser.parse_args()

    api_key = os.getenv("TMDB_API_KEY")
    token = os.getenv("TMDB_READ_ACCESS_TOKEN")
    if not api_key and not token:
        parser.error("set TMDB_API_KEY (v3) or TMDB_READ_ACCESS_TOKEN (v4)")

    links = read_links(args.links)
    if not links:
        parser.error(f"no tmdbId rows found in {args.links}")

    existing = read_existing(args.out) if args.resume else {}
    pending = [(tmdb_id, imdb_id) for tmdb_id, imdb_id in links if tmdb_id not in existing]

    print(f"{len(links)} ids, {len(pending)} to fetch, {len(links) - len(pending)} reused", file=sys.stderr)

    if pending:
        try:
            fetch_movie(pending[0][0], api_key, token, args.language)
        except Exception as exc:
            print(f"TMDB preflight failed: {exc}", file=sys.stderr)
            return 2

    results: dict[str, dict] = dict(existing)
    failures = 0

    with ThreadPoolExecutor(max_workers=max(args.workers, 1)) as pool:
        futures = {
            pool.submit(fetch_movie, tmdb_id, api_key, token, args.language): (tmdb_id, imdb_id)
            for tmdb_id, imdb_id in pending
        }
        for index, future in enumerate(as_completed(futures), start=1):
            tmdb_id, imdb_id = futures[future]
            try:
                results[tmdb_id] = to_row(tmdb_id, imdb_id, future.result())
            except Exception as exc:  # keep going, report at the end
                failures += 1
                print(f"  ! {tmdb_id}: {exc}", file=sys.stderr)
            if index % 100 == 0 or index == len(pending):
                print(f"  {index}/{len(pending)} fetched", file=sys.stderr)

    args.out.parent.mkdir(parents=True, exist_ok=True)
    temp = args.out.with_suffix(args.out.suffix + ".tmp")
    with temp.open("w", newline="", encoding="utf-8") as handle:
        writer = csv.DictWriter(handle, fieldnames=FIELDS)
        writer.writeheader()
        for tmdb_id, _ in links:
            writer.writerow(results.get(tmdb_id, to_row(tmdb_id, "", None)))
    temp.replace(args.out)

    print(f"wrote {args.out} ({len(links)} rows, {failures} failures)", file=sys.stderr)
    return 1 if failures else 0


if __name__ == "__main__":
    raise SystemExit(main())
