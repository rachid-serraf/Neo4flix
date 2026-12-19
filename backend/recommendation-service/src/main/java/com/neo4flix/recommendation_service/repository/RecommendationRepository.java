package com.neo4flix.recommendation_service.repository;

import com.neo4flix.recommendation_service.DTOs.RecommendationPage;
import com.neo4flix.recommendation_service.DTOs.RecommendationResponse;
import lombok.RequiredArgsConstructor;
import org.neo4j.driver.Value;
import org.springframework.data.neo4j.core.Neo4jClient;
import org.springframework.stereotype.Repository;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Repository
@RequiredArgsConstructor
public class RecommendationRepository {

    private final Neo4jClient client;

    private static final String PAGE_TAIL = """
            WITH collect({rec: rec, score: score}) AS ranked
            WITH size(ranked) AS total, ranked[$skip..$skip + $size] AS page
            CALL {
              WITH page
              UNWIND page AS row
              WITH row.rec AS rec, row.score AS score
              OPTIONAL MATCH (u:User)-[r:RATED]->(rec)
              WITH rec, score, avg(r.value) AS averageRating, count(DISTINCT u) AS ratingCount
              RETURN collect({
                movieId: rec.id,
                title: rec.title,
                year: rec.releaseYear,
                genres: [(rec)-[:IN_GENRE]->(g:Genre) | g.name],
                score: round(score, 4),
                posterUrl: rec.posterUrl,
                backdropUrl: rec.backdropUrl,
                description: rec.description,
                releaseDate: rec.releaseDate,
                runtime: rec.runtime,
                averageRating: averageRating,
                ratingCount: ratingCount,
                imdbId: rec.imdbId,
                tmdbId: rec.tmdbId,
                tmdbVoteAverage: rec.tmdbVoteAverage,
                tmdbVoteCount: rec.tmdbVoteCount
              }) AS items
            }
            RETURN total, items
            """;

    private static final String HYBRID = """
            CALL {
              // Content branch: liked genres (ratings >= 4) + watchlist genres
              MATCH (u:User {id: $userId})
              CALL {
                WITH u
                MATCH (u)-[r:RATED]->(:Movie)-[:IN_GENRE]->(g:Genre)
                WHERE r.value >= 4
                RETURN g, sum(r.value - 3.0) AS weight
                UNION ALL
                WITH u
                MATCH (u)-[:WATCHLIST]->(:Movie)-[:IN_GENRE]->(g:Genre)
                RETURN g, 0.5 AS weight
              }
              WITH u, g, sum(weight) AS affinity
              MATCH (g)<-[:IN_GENRE]-(rec:Movie)
              WHERE NOT EXISTS { MATCH (u)-[:RATED]->(rec) }
                AND NOT EXISTS { MATCH (u)-[:WATCHLIST]->(rec) }
              WITH rec, sum(affinity) AS raw
              OPTIONAL MATCH (rec)-[:IN_GENRE]->(rg:Genre)
              WITH rec, raw, collect(DISTINCT rg.name) AS recGenres
              RETURN rec, 0.0 AS collab,
                     raw / CASE WHEN size(recGenres) = 0 THEN 1.0 ELSE size(recGenres) END AS content,
                     0.0 AS title

              UNION ALL

              // Collaborative branch: movies highly rated by similar users
              MATCH (u:User {id: $userId})-[s:SIMILAR_TO]->(other:User)-[r:RATED]->(rec:Movie)
              WHERE NOT EXISTS { MATCH (u)-[:RATED]->(rec) }
                AND NOT EXISTS { MATCH (u)-[:WATCHLIST]->(rec) }
                AND r.value >= $minRating
              WITH rec, sum(s.score * r.value) / sum(s.score) AS collab
              RETURN rec, collab, 0.0 AS content, 0.0 AS title

              UNION ALL

              // Collaborative branch: movies on similar users' watchlists
              MATCH (u:User {id: $userId})-[s:SIMILAR_TO]->(other:User)-[:WATCHLIST]->(rec:Movie)
              WHERE NOT EXISTS { MATCH (u)-[:RATED]->(rec) }
                AND NOT EXISTS { MATCH (u)-[:WATCHLIST]->(rec) }
              WITH rec, sum(s.score) * 0.5 AS collab
              RETURN rec, collab, 0.0 AS content, 0.0 AS title

              UNION ALL

              // Franchise/title branch: a movie rated 4-5 stars pulls in same-name
              // movies (e.g. "Iron Man" -> "Iron Man 2", "Iron Man 3").
              // Titles are normalized by dropping a trailing/leading article,
              // subtitles after ": " or " - ", and trailing sequel markers
              // (numbers, roman numerals, "Part X", ...). A candidate matches on
              // its normalized title, a shared first-three-word prefix
              // ("Harry Potter ..."), or a title-prefix relationship
              // ("The Matrix" -> "The Matrix Reloaded").
              MATCH (u:User {id: $userId})-[lr:RATED]->(liked:Movie)
              WHERE lr.value >= 4 AND liked.title IS NOT NULL
              WITH u, apoc.text.regreplace(toLower(trim(liked.title)), '(?i),\\s*(the|a|an)$', '') AS t1
              WITH u, apoc.text.regreplace(t1, '(?i)^(the|a|an)\\s+', '') AS t2
              WITH u, apoc.text.regreplace(t2, '(?i)\\s*(:\\s+|\\s[-–—]\\s).*$', '') AS t3
              WITH u, trim(apoc.text.regreplace(
                     t3, '(?i)\\s+(\\d+|ii|iii|iv|v|vi|vii|viii|ix|x|xi|xii|part\\s+\\w+|chapter\\s+\\w+)$', ''
                   )) AS base
              WHERE base <> ''
              WITH u, base, apoc.text.split(base, '\\s+') AS words
              WITH u, collect(DISTINCT base) AS bases,
                     collect(DISTINCT apoc.text.join(words[0..3], ' ')) AS shorts
              MATCH (rec:Movie)
              WHERE NOT EXISTS { MATCH (u)-[:RATED]->(rec) }
                AND NOT EXISTS { MATCH (u)-[:WATCHLIST]->(rec) }
                AND rec.title IS NOT NULL
              WITH rec, bases, shorts,
                   apoc.text.regreplace(toLower(trim(rec.title)), '(?i),\\s*(the|a|an)$', '') AS r1
              WITH rec, bases, shorts, apoc.text.regreplace(r1, '(?i)^(the|a|an)\\s+', '') AS r2
              WITH rec, bases, shorts, apoc.text.regreplace(r2, '(?i)\\s*(:\\s+|\\s[-–—]\\s).*$', '') AS r3
              WITH rec, bases, shorts, trim(apoc.text.regreplace(
                     r3, '(?i)\\s+(\\d+|ii|iii|iv|v|vi|vii|viii|ix|x|xi|xii|part\\s+\\w+|chapter\\s+\\w+)$', ''
                   )) AS recBase
              WITH rec, bases, shorts, recBase, apoc.text.split(recBase, '\\s+') AS recWords
              WITH rec, bases, shorts, recBase, apoc.text.join(recWords[0..3], ' ') AS recShort
              WITH rec, recBase, recShort, bases, shorts,
                   (CASE WHEN recBase IN bases THEN 1.0 ELSE 0.0 END
                    + CASE WHEN recShort IN shorts THEN 1.0 ELSE 0.0 END
                    + CASE WHEN any(k IN bases WHERE size(k) >= 4
                                    AND (recBase STARTS WITH k OR k STARTS WITH recBase))
                           THEN 1.0 ELSE 0.0 END) AS title
              WHERE title > 0
              RETURN rec, 0.0 AS collab, 0.0 AS content, title
            }
            WITH rec, sum(collab) AS collabRaw, sum(content) AS contentRaw, sum(title) AS titleRaw
            WITH collect({rec: rec, c: collabRaw, b: contentRaw, t: titleRaw}) AS rows,
                 max(collabRaw) AS maxC, max(contentRaw) AS maxB, max(titleRaw) AS maxT
            UNWIND rows AS row
            WITH row.rec AS rec,
                 row.c / CASE WHEN maxC > 0 THEN maxC ELSE 1.0 END AS normC,
                 row.b / CASE WHEN maxB > 0 THEN maxB ELSE 1.0 END AS normB,
                 row.t / CASE WHEN maxT > 0 THEN maxT ELSE 1.0 END AS normT
            WITH rec, 0.5 * normC + 0.2 * normB + 0.3 * normT AS score
            ORDER BY score DESC, rec.id ASC
            """ + PAGE_TAIL;

    private static final String COLD_START = """
            MATCH (rec:Movie)
            WHERE rec.releaseYear IS NOT NULL
              AND NOT EXISTS { MATCH (:User {id: $userId})-[:RATED]->(rec) }
              AND NOT EXISTS { MATCH (:User {id: $userId})-[:WATCHLIST]->(rec) }
            OPTIONAL MATCH (u:User)-[r:RATED]->(rec)
            WITH rec, avg(r.value) AS avgUserRating, count(DISTINCT u) AS ratingCount
            WHERE ratingCount >= $minRatings
            WITH rec, avgUserRating AS score
            ORDER BY score DESC, ratingCount DESC, rec.id ASC
            """ + PAGE_TAIL;

    public RecommendationPage hybridPage(String userId, int page, int size, int skip, double minRating) {
        Map<String, Object> params = params(size, skip);
        params.put("userId", userId);
        params.put("minRating", minRating);
        return fetchPage(HYBRID, params, page, size);
    }

    public RecommendationPage coldStartPage(String userId, int page, int size, int skip, int minRatings) {
        Map<String, Object> params = params(size, skip);
        params.put("userId", userId);
        params.put("minRatings", minRatings);
        return fetchPage(COLD_START, params, page, size);
    }

    private RecommendationPage fetchPage(String cypher, Map<String, Object> params, int page, int size) {
        return client.query(cypher).bindAll(params).fetchAs(RecommendationPage.class)
                .mappedBy((ts, row) -> new RecommendationPage(
                        items(row.get("items")), page, size, row.get("total").asLong()))
                .one().orElse(new RecommendationPage(List.of(), page, size, 0));
    }

    private static List<RecommendationResponse> items(Value value) {
        List<RecommendationResponse> items = new ArrayList<>();
        if (value == null || value.isNull()) return items;
        for (Value entry : value.values()) {
            Map<String, Object> map = entry.asMap();
            items.add(new RecommendationResponse(
                    text(map.get("movieId")),
                    text(map.get("title")),
                    integer(map.get("year")),
                    genres(map.get("genres")),
                    decimal(map.get("score")),
                    text(map.get("posterUrl")),
                    text(map.get("backdropUrl")),
                    text(map.get("description")),
                    text(map.get("releaseDate")),
                    integer(map.get("runtime")),
                    decimal(map.get("averageRating")),
                    longValue(map.get("ratingCount")),
                    text(map.get("imdbId")),
                    longValue(map.get("tmdbId")),
                    decimal(map.get("tmdbVoteAverage")),
                    integer(map.get("tmdbVoteCount"))));
        }
        return items;
    }

    private static Map<String, Object> params(int size, int skip) {
        Map<String, Object> p = new HashMap<>();
        p.put("size", size);
        p.put("skip", skip);
        return p;
    }

    private static String text(Object value) {
        return value == null ? null : value.toString();
    }

    private static Integer integer(Object value) {
        return value instanceof Number number ? number.intValue() : null;
    }

    private static Double decimal(Object value) {
        return value instanceof Number number ? number.doubleValue() : null;
    }

    private static Long longValue(Object value) {
        return value instanceof Number number ? number.longValue() : null;
    }

    private static List<String> genres(Object value) {
        if (!(value instanceof List<?> list)) return List.of();
        return list.stream().map(Object::toString).toList();
    }
}
