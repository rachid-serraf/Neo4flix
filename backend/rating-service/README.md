# Ratings and watchlists

Run `./gradlew :rating-service:bootRun` from `backend/` with the same Neo4j connection and `JWT_SECRET` as the user service. The gateway (default `http://localhost:8080`) forwards the paths below unchanged. Send `Authorization: Bearer <token>` from `POST /users/auth/login`. Personal operations use the verified JWT subject as the user ID.

| Method and path | Request | Success |
| --- | --- | --- |
| `POST /ratings` | `{"movieId":"1","value":4.5}` | `200` rating; creates or replaces this user's rating |
| `PUT /ratings/{movieId}` | `{"value":5}` | `200` updated rating; requires an existing rating |
| `DELETE /ratings/{movieId}` | — | `204` |
| `GET /ratings/me?page=0&size=20` | — | `200` `{items, page, size, total}`, newest rating first |
| `GET /ratings/me/{movieId}` | — | `200` rating, or `404` if not yet rated |
| `GET /ratings/movie/{movieId}/summary` | — | `200` `{movieId, averageRating, ratingCount}` across all users |
| `POST /watchlist/{movieId}` | — | `200` entry; adding again preserves its original `addedAt` |
| `DELETE /watchlist/{movieId}` | — | `204` |
| `GET /watchlist` | — | `200` array of entries, newest addition first |

Ratings include `movieId`, `title`, `posterUrl`, `value` and `timestamp`; watchlist entries include `movieId`, `title`, `posterUrl` and `addedAt`. IDs are returned as strings; times are UTC ISO-8601. Both lists use `movieId` as a tie-breaker. Pages start at zero and `size` must be 1–100.

Values must be **0.5–5 in half-star steps**. Invalid inputs return `400`, a missing or invalid bearer token returns `401`, and a missing movie, rating to update/remove, or watchlist entry to remove returns `404`. An existing movie with no ratings returns `averageRating: null` and `ratingCount: 0`.

Run `./gradlew :rating-service:test` from `backend/` with Docker running. The integration tests start their own Neo4j container.
