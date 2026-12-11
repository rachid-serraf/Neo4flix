package com.neo4flix.rating_service;

import com.neo4flix.rating_service.DTOs.RatingPage;
import com.neo4flix.rating_service.DTOs.RatingResponse;
import com.neo4flix.rating_service.DTOs.RatingSummary;
import com.neo4flix.rating_service.DTOs.WatchlistEntry;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.data.neo4j.core.Neo4jClient;
import org.springframework.http.MediaType;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.web.client.RestClient;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.neo4j.Neo4jContainer;

import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicLong;

import static org.junit.jupiter.api.Assertions.*;

@Testcontainers
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = "jwt.secret=" + MovieActivityApiTests.TEST_KEY)
class MovieActivityApiTests {
    static final String TEST_KEY = "test-only-rating-service-signing-key";
    @Container static final Neo4jContainer db = new Neo4jContainer("neo4j:5-community").withRandomPassword();
    private static final AtomicLong movieIds = new AtomicLong();

    @DynamicPropertySource
    static void database(DynamicPropertyRegistry registry) {
        registry.add("spring.neo4j.uri", db::getBoltUrl);
        registry.add("spring.neo4j.authentication.username", () -> "neo4j");
        registry.add("spring.neo4j.authentication.password", db::getAdminPassword);
    }

    @Autowired Neo4jClient graph;
    @LocalServerPort int port;
    final long movie = movieIds.incrementAndGet();
    final String otherMovie = UUID.randomUUID().toString();
    final String aliceId = UUID.randomUUID().toString();
    final String bobId = UUID.randomUUID().toString();
    RestClient alice, bob;

    @BeforeEach
    void setUp() {
        graph.query("""
                CREATE (:User {id: $alice}), (:User {id: $bob}), (:Movie {id: $movie, title: 'First film'}),
                       (:Movie {id: $otherMovie, title: 'Second film'})
                """).bindAll(Map.of("alice", aliceId, "bob", bobId, "movie", movie, "otherMovie", otherMovie)).run();
        alice = client(aliceId);
        bob = client(bobId);
    }

    private RestClient client(String subject) {
        var builder = RestClient.builder().baseUrl("http://localhost:" + port);
        if (subject != null) {
            String jwt = Jwts.builder().subject(subject).claim("role", "USER")
                    .signWith(Keys.hmacShaKeyFor(TEST_KEY.getBytes(StandardCharsets.UTF_8))).compact();
            builder.defaultHeaders(h -> h.setBearerAuth(jwt));
        }
        return builder.build();
    }

    private static RestClient.RequestBodySpec postRating(RestClient client, Map<String, ?> body) {
        return client.post().uri("/ratings").contentType(MediaType.APPLICATION_JSON).body(body);
    }

    private static int status(RestClient.RequestHeadersSpec<?> request) {
        return request.exchange((req, response) -> response.getStatusCode().value());
    }

    private RatingSummary summary() {
        return alice.get().uri("/ratings/movie/{id}/summary", movie).retrieve().body(RatingSummary.class);
    }

    @Test
    void repeatedRatingsUpdateOneRelationshipAndTheSummaryTracksBothUsers() {
        assertEquals(new RatingSummary(String.valueOf(movie), null, 0), summary());
        var first = postRating(alice, Map.of("movieId", movie, "value", 0.5)).retrieve().body(RatingResponse.class);
        assertNotNull(first.timestamp());
        var replacement = postRating(alice, Map.of("movieId", movie, "value", 4.5)).retrieve().body(RatingResponse.class);
        assertFalse(replacement.timestamp().isBefore(first.timestamp()));
        assertEquals(new RatingSummary(String.valueOf(movie), 4.5, 1), summary());
        assertEquals(404, status(bob.get().uri("/ratings/me/{id}", movie)));
        assertEquals(404, status(bob.delete().uri("/ratings/{id}", movie)));
        assertEquals(404, status(bob.put().uri("/ratings/{id}", movie).body(Map.of("value", 3))));

        var updated = alice.put().uri("/ratings/{id}", movie).body(Map.of("value", 5)).retrieve().body(RatingResponse.class);
        assertEquals(5, updated.value());
        assertEquals(updated, alice.get().uri("/ratings/me/{id}", movie).retrieve().body(RatingResponse.class));
        postRating(bob, Map.of("movieId", movie, "value", 2.5)).retrieve().toBodilessEntity();
        assertEquals(new RatingSummary(String.valueOf(movie), 3.75, 2), summary());
        assertEquals(204, status(alice.delete().uri("/ratings/{id}", movie)));
        assertEquals(404, status(alice.get().uri("/ratings/me/{id}", movie)));
        assertEquals(new RatingSummary(String.valueOf(movie), 2.5, 1), summary());
    }

    @Test
    void pagesOnlyTheCallersRatingsIncludingImportedRelationships() {
        graph.query("""
                MATCH (u:User {id: $user}), (m:Movie {id: $movie})
                CREATE (u)-[:RATED {value: 3.5, timestamp: datetime({epochSeconds: 100})}]->(m)
                """).bindAll(Map.of("user", aliceId, "movie", movie)).run();
        var recent = postRating(alice, Map.of("movieId", otherMovie, "value", 4, "userId", bobId)).retrieve().body(RatingResponse.class);
        assertEquals(List.of(recent), alice.get().uri("/ratings/me?size=1").retrieve().body(RatingPage.class).items());
        var older = alice.get().uri("/ratings/me?page=1&size=1").retrieve().body(RatingPage.class);
        assertEquals(2, older.total());
        assertEquals("First film", older.items().getFirst().title());
        assertEquals(new RatingPage(List.of(), 2, 1, 2), alice.get().uri("/ratings/me?page=2&size=1").retrieve().body(RatingPage.class));
        assertEquals(0, bob.get().uri("/ratings/me").retrieve().body(RatingPage.class).total());
    }

    @Test
    void watchlistMembershipIsIdempotentAndPrivate() {
        var entry = alice.post().uri("/watchlist/{id}", movie).retrieve().body(WatchlistEntry.class);
        assertNotNull(entry.addedAt());
        assertEquals(entry, alice.post().uri("/watchlist/{id}", movie).retrieve().body(WatchlistEntry.class));
        assertArrayEquals(new WatchlistEntry[]{entry}, alice.get().uri("/watchlist").retrieve().body(WatchlistEntry[].class));
        assertEquals(0, bob.get().uri("/watchlist").retrieve().body(WatchlistEntry[].class).length);
        assertEquals(404, status(bob.delete().uri("/watchlist/{id}", movie)));
        bob.post().uri("/watchlist/{id}", movie).retrieve().toBodilessEntity();
        assertEquals(204, status(alice.delete().uri("/watchlist/{id}", movie)));
        assertEquals(0, alice.get().uri("/watchlist").retrieve().body(WatchlistEntry[].class).length);
        assertEquals(1, bob.get().uri("/watchlist").retrieve().body(WatchlistEntry[].class).length);
    }

    @Test
    void rejectsInvalidRequestsAndDistinguishesMissingMoviesFromUnratedOnes() {
        assertEquals(401, status(client(null).get().uri("/ratings/me")));
        assertEquals(401, status(client(null).post().uri("/watchlist/{id}", movie)));
        for (double value : List.of(0.0, 0.75, 5.5)) {
            assertEquals(400, status(postRating(alice, Map.of("movieId", movie, "value", value))));
            assertEquals(400, status(alice.put().uri("/ratings/{id}", movie).body(Map.of("value", value))));
        }
        assertEquals(400, status(postRating(alice, Map.of("movieId", movie))));
        assertEquals(400, status(postRating(alice, Map.of("value", 3))));
        for (String invalid : List.of("page=-1", "size=0", "size=101")) {
            assertEquals(400, status(alice.get().uri("/ratings/me?" + invalid)));
        }
        assertEquals(404, status(postRating(alice, Map.of("movieId", "missing", "value", 3))));
        assertEquals(404, status(postRating(alice, Map.of("movieId", movie + ".5", "value", 3))));
        assertEquals(404, status(alice.get().uri("/ratings/movie/missing/summary")));
        assertEquals(404, status(alice.post().uri("/watchlist/missing")));
        assertEquals(404, status(alice.delete().uri("/watchlist/missing")));
        assertEquals(0, summary().ratingCount());
    }
}
