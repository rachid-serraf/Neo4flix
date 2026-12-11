package com.neo4flix.rating_service.repository;

import com.neo4flix.rating_service.DTOs.RatingResponse;
import com.neo4flix.rating_service.DTOs.RatingSummary;
import com.neo4flix.rating_service.DTOs.WatchlistEntry;
import lombok.RequiredArgsConstructor;
import org.springframework.data.neo4j.core.Neo4jClient;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Map;
import java.util.Optional;

@Repository
@RequiredArgsConstructor
public class MovieActivityRepository {

    private final Neo4jClient client;

    // Use the ID index for both storage types, but don't let toIntegerOrNull turn "1.5" into movie 1.
    private static final String MOVIE = """
            MATCH (m:Movie) WHERE m.id IN [$movieId, toIntegerOrNull($movieId)] AND toString(m.id) = $movieId
            """;
    private static final String USER_AND_MOVIE = "MATCH (u:User {id: $userId})\n" + MOVIE;
    private static final String OWN_RATING = USER_AND_MOVIE + "MATCH (u)-[r:RATED]->(m)\n";
    private static final String USER_RATINGS = "MATCH (:User {id: $userId})-[r:RATED]->(m:Movie)\n";
    private static final String RETURN_MOVIE = "RETURN toString(m.id) AS movieId, m.title AS title, m.posterUrl AS posterUrl, ";
    private static final String RETURN_RATING = RETURN_MOVIE + "r.value AS value, r.timestamp AS timestamp\n";
    private static final String RETURN_ENTRY = RETURN_MOVIE + "w.addedAt AS addedAt\n";

    public Optional<RatingResponse> upsertRating(String userId, String movieId, double value) {
        return ratings(USER_AND_MOVIE + """
                MERGE (u)-[r:RATED]->(m)
                SET r.value = $value, r.timestamp = datetime()
                """ + RETURN_RATING, Map.of("userId", userId, "movieId", movieId, "value", value)).one();
    }

    public Optional<RatingResponse> updateRating(String userId, String movieId, double value) {
        return ratings(OWN_RATING + "SET r.value = $value, r.timestamp = datetime()\n" + RETURN_RATING,
                Map.of("userId", userId, "movieId", movieId, "value", value)).one();
    }

    public boolean deleteRating(String userId, String movieId) {
        return delete(OWN_RATING + "DELETE r", userId, movieId);
    }

    public Optional<RatingResponse> findRating(String userId, String movieId) {
        return ratings(OWN_RATING + RETURN_RATING, Map.of("userId", userId, "movieId", movieId)).one();
    }

    public List<RatingResponse> listRatings(String userId, long skip, int size) {
        return ratings(USER_RATINGS + RETURN_RATING + "ORDER BY timestamp DESC, movieId SKIP $skip LIMIT $size",
                Map.of("userId", userId, "skip", skip, "size", size)).all().stream().toList();
    }

    public long countRatings(String userId) {
        return client.query(USER_RATINGS + "RETURN count(r)").bind(userId).to("userId")
                .fetchAs(Long.class).one().orElseThrow();
    }

    public Optional<RatingSummary> summary(String movieId) {
        return client.query(MOVIE + """
                OPTIONAL MATCH (:User)-[r:RATED]->(m)
                RETURN toString(m.id) AS movieId, round(avg(r.value), 2) AS averageRating, count(r) AS ratingCount
                """).bind(movieId).to("movieId").fetchAs(RatingSummary.class)
                .mappedBy((ts, row) -> new RatingSummary(row.get("movieId").asString(),
                        row.get("averageRating").isNull() ? null : row.get("averageRating").asDouble(),
                        row.get("ratingCount").asLong())).one();
    }

    public Optional<WatchlistEntry> addToWatchlist(String userId, String movieId) {
        return entries(USER_AND_MOVIE + """
                MERGE (u)-[w:WATCHLIST]->(m)
                ON CREATE SET w.addedAt = datetime()
                """ + RETURN_ENTRY, Map.of("userId", userId, "movieId", movieId)).one();
    }

    public boolean removeFromWatchlist(String userId, String movieId) {
        return delete(USER_AND_MOVIE + "MATCH (u)-[w:WATCHLIST]->(m) DELETE w", userId, movieId);
    }

    public List<WatchlistEntry> watchlist(String userId) {
        return entries("MATCH (:User {id: $userId})-[w:WATCHLIST]->(m:Movie)\n" + RETURN_ENTRY
                + "ORDER BY addedAt DESC, movieId", Map.of("userId", userId)).all().stream().toList();
    }

    private boolean delete(String cypher, String userId, String movieId) {
        return client.query(cypher).bindAll(Map.of("userId", userId, "movieId", movieId))
                .run().counters().relationshipsDeleted() > 0;
    }

    private Neo4jClient.RecordFetchSpec<RatingResponse> ratings(String cypher, Map<String, Object> params) {
        return client.query(cypher).bindAll(params).fetchAs(RatingResponse.class)
                .mappedBy((ts, row) -> new RatingResponse(row.get("movieId").asString(), row.get("title").asString(null),
                        row.get("posterUrl").asString(null), row.get("value").asDouble(), row.get("timestamp").asZonedDateTime().toInstant()));
    }

    private Neo4jClient.RecordFetchSpec<WatchlistEntry> entries(String cypher, Map<String, Object> params) {
        return client.query(cypher).bindAll(params).fetchAs(WatchlistEntry.class)
                .mappedBy((ts, row) -> new WatchlistEntry(row.get("movieId").asString(), row.get("title").asString(null),
                        row.get("posterUrl").asString(null), row.get("addedAt").asZonedDateTime().toInstant()));
    }
}
