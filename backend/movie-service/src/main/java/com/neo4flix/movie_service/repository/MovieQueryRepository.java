package com.neo4flix.movie_service.repository;

import com.neo4flix.movie_service.DTOs.MovieResponse;
import lombok.RequiredArgsConstructor;
import org.neo4j.driver.Value;
import org.springframework.data.neo4j.core.Neo4jClient;
import org.springframework.stereotype.Repository;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

@Repository
@RequiredArgsConstructor
public class MovieQueryRepository {

    private final Neo4jClient client;

    private static final String FILTER = """
        MATCH (m:Movie)
        WHERE ($title IS NULL OR toLower(m.title) CONTAINS toLower($title))
          AND ($year IS NULL OR m.releaseYear = $year)
          AND ($genre IS NULL OR EXISTS {
                MATCH (m)-[:IN_GENRE]->(g0:Genre)
                WHERE toLower(g0.name) = toLower($genre) })
        """;

    private static final String ENRICH = """
        OPTIONAL MATCH (m)-[:IN_GENRE]->(g:Genre)
        WITH m, collect(g.name) AS genres
        OPTIONAL MATCH (:User)-[r:RATED]->(m)
        RETURN m.id AS id, m.title AS title, m.releaseYear AS releaseYear,
               genres, avg(r.rating) AS averageRating, count(r) AS ratingCount,
               m.description AS description, m.posterUrl AS posterUrl,
               m.backdropUrl AS backdropUrl, m.imdbId AS imdbId,
               m.tmdbId AS tmdbId, m.releaseDate AS releaseDate, m.runtime AS runtime,
               m.tmdbVoteAverage AS tmdbVoteAverage, m.tmdbVoteCount AS tmdbVoteCount
        """;                                               // r.rating: verify

    public List<MovieResponse> search(String title, String genre, Integer year, int skip, int limit) {
        String cypher = FILTER + """
            WITH m ORDER BY m.title, m.id SKIP $skip LIMIT $limit
            """ + ENRICH + " ORDER BY title, id";
        Map<String, Object> p = params(title, genre, year);
        p.put("skip", skip);
        p.put("limit", limit);
        return client.query(cypher).bindAll(p).fetchAs(MovieResponse.class)
                .mappedBy((ts, rec) -> map(rec)).all().stream().toList();
    }

    public long count(String title, String genre, Integer year) {
        return client.query(FILTER + " RETURN count(m) AS c")
                .bindAll(params(title, genre, year)).fetchAs(Long.class).one().orElse(0L);
    }

    public Optional<MovieResponse> findOne(String id) {
        return client.query("MATCH (m:Movie {id: $id}) " + ENRICH)
                .bind(id).to("id").fetchAs(MovieResponse.class)
                .mappedBy((ts, rec) -> map(rec)).one();
    }

    public List<String> genres() {
        return client.query("MATCH (g:Genre) RETURN g.name AS name ORDER BY name")
                .fetchAs(String.class).mappedBy((ts, rec) -> rec.get("name").asString())
                .all().stream().toList();
    }

    public long nextId() {
        return client.query("MATCH (m:Movie) RETURN coalesce(max(m.id), 0) + 1 AS n")
                .fetchAs(Long.class).one().orElse(1L);
    }

    private static Map<String, Object> params(String title, String genre, Integer year) {
        Map<String, Object> p = new HashMap<>();
        p.put("title", title);
        p.put("genre", genre);
        p.put("year", year);
        return p;
    }

    private static MovieResponse map(org.neo4j.driver.Record rec) {
        Value avg = rec.get("averageRating");
        Value year = rec.get("releaseYear");
        return new MovieResponse(
                rec.get("id").asString(),
                rec.get("title").asString(),
                year.isNull() ? null : year.asInt(),
                rec.get("genres").asList(Value::asString),
                avg.isNull() ? null : Math.round(avg.asDouble() * 100.0) / 100.0,
                rec.get("ratingCount").asLong(),
                string(rec, "description"),
                string(rec, "posterUrl"),
                string(rec, "backdropUrl"),
                string(rec, "imdbId"),
                longOrNull(rec, "tmdbId"),
                string(rec, "releaseDate"),
                intOrNull(rec, "runtime"),
                doubleOrNull(rec, "tmdbVoteAverage"),
                intOrNull(rec, "tmdbVoteCount"));
    }

    private static String string(org.neo4j.driver.Record rec, String key) {
        Value value = rec.get(key);
        return value == null || value.isNull() ? null : value.asString();
    }

    private static Long longOrNull(org.neo4j.driver.Record rec, String key) {
        Value value = rec.get(key);
        return value == null || value.isNull() ? null : value.asLong();
    }

    private static Integer intOrNull(org.neo4j.driver.Record rec, String key) {
        Value value = rec.get(key);
        return value == null || value.isNull() ? null : value.asInt();
    }

    private static Double doubleOrNull(org.neo4j.driver.Record rec, String key) {
        Value value = rec.get(key);
        return value == null || value.isNull() ? null : value.asDouble();
    }
}