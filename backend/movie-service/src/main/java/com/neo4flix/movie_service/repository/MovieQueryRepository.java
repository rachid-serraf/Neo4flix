package com.neo4flix.movie_service.repository;

import com.neo4flix.movie_service.DTOs.MovieRequest;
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
        WHERE ($title IS NULL
               OR toLower(m.title) CONTAINS toLower($title)
               OR toLower(coalesce(m.description, '')) CONTAINS toLower($title))
          AND ($year IS NULL OR m.releaseYear = $year)
          AND ($genre IS NULL OR EXISTS {
                MATCH (m)-[:IN_GENRE]->(g0:Genre)
                WHERE toLower(g0.name) = toLower($genre) })
        """;

    private static final String ENRICH = """
        OPTIONAL MATCH (m)-[:IN_GENRE]->(g:Genre)
        WITH m, collect(g.name) AS genres
        OPTIONAL MATCH (:User)-[r:RATED]->(m)
        RETURN toString(m.id) AS id, m.title AS title, m.releaseYear AS releaseYear,
               genres, avg(r.value) AS averageRating, count(r) AS ratingCount,
               m.description AS description, m.posterUrl AS posterUrl,
               m.backdropUrl AS backdropUrl, m.imdbId AS imdbId,
               m.tmdbId AS tmdbId, m.releaseDate AS releaseDate, m.runtime AS runtime,
               m.tmdbVoteAverage AS tmdbVoteAverage, m.tmdbVoteCount AS tmdbVoteCount
        """;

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
        return client.query("MATCH (m:Movie) WHERE toString(m.id) = $id " + ENRICH)
                .bind(id).to("id").fetchAs(MovieResponse.class)
                .mappedBy((ts, rec) -> map(rec)).one();
    }

    public List<String> genres() {
        return client.query("MATCH (g:Genre) RETURN g.name AS name ORDER BY name")
                .fetchAs(String.class).mappedBy((ts, rec) -> rec.get("name").asString())
                .all().stream().toList();
    }

    public boolean exists(String id) {
        return client.query("MATCH (m:Movie) WHERE toString(m.id) = $id RETURN count(m) AS c")
                .bind(id).to("id").fetchAs(Long.class).one().orElse(0L) > 0;
    }

    public void create(String id, MovieRequest r) {
        client.query("""
                CREATE (m:Movie {id: $id})
                SET m.title = $title, m.releaseYear = $releaseYear,
                    m.description = $description, m.posterUrl = $posterUrl,
                    m.backdropUrl = $backdropUrl, m.imdbId = $imdbId,
                    m.tmdbId = $tmdbId, m.releaseDate = $releaseDate,
                    m.runtime = $runtime, m.tmdbVoteAverage = $tmdbVoteAverage,
                    m.tmdbVoteCount = $tmdbVoteCount
                WITH m
                UNWIND $genres AS gName
                MERGE (g:Genre {name: gName})
                MERGE (m)-[:IN_GENRE]->(g)
                """).bindAll(writeParams(id, r)).run();
    }

    public void update(String id, MovieRequest r) {
        client.query("""
                MATCH (m:Movie) WHERE toString(m.id) = $id
                SET m.title = $title, m.releaseYear = $releaseYear,
                    m.description = $description, m.posterUrl = $posterUrl,
                    m.backdropUrl = $backdropUrl, m.imdbId = $imdbId,
                    m.tmdbId = $tmdbId, m.releaseDate = $releaseDate,
                    m.runtime = $runtime, m.tmdbVoteAverage = $tmdbVoteAverage,
                    m.tmdbVoteCount = $tmdbVoteCount
                WITH m
                OPTIONAL MATCH (m)-[old:IN_GENRE]->(:Genre)
                WITH m, collect(old) AS oldGenres
                FOREACH (rel IN oldGenres | DELETE rel)
                WITH m
                UNWIND $genres AS gName
                MERGE (g:Genre {name: gName})
                MERGE (m)-[:IN_GENRE]->(g)
                """).bindAll(writeParams(id, r)).run();
    }

    public void delete(String id) {
        client.query("MATCH (m:Movie) WHERE toString(m.id) = $id DETACH DELETE m")
                .bind(id).to("id").run();
    }

    private static Map<String, Object> writeParams(String id, MovieRequest r) {
        Map<String, Object> p = new HashMap<>();
        p.put("id", id);
        p.put("title", r.title().trim());
        p.put("releaseYear", r.releaseYear());
        p.put("genres", r.genres().stream()
                .map(String::trim).filter(name -> !name.isEmpty()).distinct().toList());
        p.put("description", trimToNull(r.description()));
        p.put("posterUrl", trimToNull(r.posterUrl()));
        p.put("backdropUrl", trimToNull(r.backdropUrl()));
        p.put("imdbId", trimToNull(r.imdbId()));
        p.put("tmdbId", r.tmdbId());
        p.put("releaseDate", trimToNull(r.releaseDate()));
        p.put("runtime", r.runtime());
        p.put("tmdbVoteAverage", r.tmdbVoteAverage());
        p.put("tmdbVoteCount", r.tmdbVoteCount());
        return p;
    }

    private static String trimToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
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