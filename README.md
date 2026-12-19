# Neo4flix

**Neo4flix** is a full-stack movie recommendation engine powered by a **Neo4j** graph database, **Spring Boot** microservices, and an **Angular** frontend, fully containerized with **Docker**.

Instead of relying on traditional relational joins, Neo4flix models users, movies, genres, ratings, and social connections as a connected graph to deliver real-time, personalized recommendations via **Cypher** traversals.

---

## Architecture Overview

```text
                        ┌──────────────────────┐
                        │   Angular Frontend   │
                        │     (HTTPS / UI)     │
                        └──────────┬───────────┘
                                   │
                        ┌──────────▼───────────┐
                        │  API Gateway / Proxy │
                        │  (JWT / 2FA / TLS)   │
                        └──────────┬───────────┘
                                   │
        ┌──────────────────────────┼──────────────────────────┐
        │                          │                          │
┌───────▼────────┐        ┌────────▼───────┐        ┌─────────▼────────┐
│  User Service  │        │ Movie Service  │        │  Rating Service  │
│  (Spring Boot) │        │ (Spring Boot)  │        │  (Spring Boot)   │
└───────┬────────┘        └────────┬───────┘        └─────────┬────────┘
        │                          │                          │
        └──────────────────────────┼──────────────────────────┘
                                   │
                        ┌──────────▼───────────┐
                        │Recommendation Service│
                        │    (Spring Boot)     │
                        └──────────┬───────────┘
                                   │
                        ┌──────────▼───────────┐
                        │   Neo4j Graph DB     │
                        │ (Nodes & Cypher API) │
                        └──────────────────────┘
```

### Tech Stack
* **Database:** Neo4j 5.x (Graph Database)
* **Backend:** Java 17+, Spring Boot 3.x, Spring Data Neo4j, Spring Security
* **Frontend:** Angular 17+, TypeScript, RxJS
* **Security:** JWT / OAuth2, Role-Based Access Control (RBAC), TOTP Two-Factor Authentication (2FA), HTTPS
* **DevOps:** Docker & Docker Compose

---

## Graph Data Model

```text
(:User)-[:RATED {value, timestamp}]->(:Movie)-[:IN_GENRE]->(:Genre)
(:User)-[:WATCHLIST {addedAt}]->(:Movie)
(:User)-[:FRIEND_WITH]->(:User)
```

### Nodes & Relationships
* **Nodes:**
  * `User`: `{id, username, email, passwordHash, roles, twoFactorEnabled}`
  * `Movie`: `{id, title, description, releaseYear, posterUrl}`
  * `Genre`: `{name}`
* **Relationships:**
  * `(:User)-[:RATED {value, timestamp}]->(:Movie)`
  * `(:Movie)-[:IN_GENRE]->(:Genre)`
  * `(:User)-[:WATCHLIST {addedAt}]->(:Movie)`
  * `(:User)-[:FRIEND_WITH]->(:User)`

---

## Project Structure

```text
neo4flix/
├── backend/                 # Spring Boot services
│   ├── user-service/        # Authentication, 2FA, profiles, friends
│   ├── movie-service/       # Movie CRUD, search, and genre filtering
│   ├── rating-service/      # Movie ratings CRUD & averages
│   └── recommendation-service/ # Cypher-powered recommendation engine
├── frontend/                # Angular web application
├── apache/                  # Apache web server for the UI + /api reverse proxy
├── backend/Dockerfile       # Shared multi-stage image for Spring services
├── docker-compose.yml       # Full stack orchestration
├── .env.example             # Environment variable template (copy to .env)
└── README.md
```

---

## Getting Started

### Prerequisites
* [Docker](https://docs.docker.com/get-docker/) & [Docker Compose](https://docs.docker.com/compose/)
* Java 17+ & Maven (optional, for local non-Docker development)
* Node.js 20+ & Angular CLI (optional, for local frontend development)

### 1. Clone the Repository
```bash
git clone https://github.com/your-username/neo4flix.git
cd neo4flix
```

### 2. Configure Environment Variables
Copy the example environment file and update the secrets:
```bash
cp .env.example .env
```

Example `.env` variables:
```env
NEO4J_USERNAME=neo4j
NEO4J_PASSWORD=change-this-local-password

NEO4J_URI=bolt://localhost:7687
```

### 3. Build and Run with Docker Compose
```bash
docker compose up --build -d
```

### Local Development (hot reload)
`dev.sh` starts Neo4j, all Spring services, and the Angular dev server in the background, then opens a small console for tailing logs:
```bash
./dev.sh
```
Follow a single service (`movie-service`, `user-service`, `rating-service`, `recommendation-service`, `api-gateway`, `frontend`) or `all`; use `status`, `restart <service>`, `stop <service>`, and `q` to quit. Logs are written to `.dev/logs/`. Ctrl+C, Ctrl+D, or closing the terminal stops every process the script started.

Useful flags: `--no-neo4j`, `--no-frontend`, and `--only movie-service,user-service`.

### 4. Access the Services
* **Frontend Application (Apache):** `https://localhost` (or `APACHE_HTTPS_PORT`; HTTP redirects to HTTPS)
* **Backend API (proxied by Apache):** `https://localhost/api/...`
* **Neo4j Browser:** `http://localhost:7474`

Apache generates a self-signed certificate for `localhost` during the image build. Browsers will warn until you accept it (or replace `/usr/local/apache2/conf/server.crt` and `server.key` with a trusted certificate).

Apache serves the built Angular app, falls back to `index.html` for client-side routes, and proxies `/api/*` to the containerized `api-gateway`. The Spring services are only reachable on the Compose network.

---

## Core Microservices & Endpoints

| Service | Base Path | Responsibilities |
| :--- | :--- | :--- |
| **User Service** | `/users/auth`, `/users/me` | Registration, login, JWT issuance, and the signed-in user's profile |
| **Movie Service** | `/api/movies` | Create/update/delete movies, multi-criteria search (title/description, genre, year) |
| **Rating Service** | `/ratings`, `/watchlist` | [Personal ratings, movie summaries, and watchlists](backend/rating-service/README.md) |
| **Recommendation Service** | `/api/recommendations` | Personalized movie suggestions filtered by genre and release year |

---

## Sample Cypher Recommendation Queries

### 1. Content-Based Filtering (Shared Genres)
Recommends unseen movies sharing genres with films the user rated `4` or higher:
```cypher
MATCH (u:User {id: $userId})-[r:RATED]->(m:Movie)-[:IN_GENRE]->(g:Genre)<-[:IN_GENRE]-(rec:Movie)
WHERE r.value >= 4 AND NOT (u)-[:RATED]->(rec)
RETURN rec, COUNT(DISTINCT g) AS matchingGenres, AVG(r.value) AS relevance
ORDER BY matchingGenres DESC, relevance DESC
LIMIT 10;
```

### 2. Collaborative Filtering (Similar Users)
Finds users who rated the same movies highly and suggests their other favorites:
```cypher
MATCH (u:User {id: $userId})-[r1:RATED]->(m:Movie)<-[r2:RATED]-(other:User)-[r3:RATED]->(rec:Movie)
WHERE r1.value >= 4 AND r2.value >= 4 AND r3.value >= 4
  AND u <> other
  AND NOT (u)-[:RATED]->(rec)
RETURN rec, COUNT(DISTINCT other) AS similarUsersCount, AVG(r3.value) AS avgScore
ORDER BY similarUsersCount DESC, avgScore DESC
LIMIT 10;
```

### 3. Social Recommendations (Friends' Favorites)
Suggests top-rated movies watched by connected friends:
```cypher
MATCH (u:User {id: $userId})-[:FRIEND_WITH]-(friend:User)-[r:RATED]->(rec:Movie)
WHERE r.value >= 4 AND NOT (u)-[:RATED]->(rec)
RETURN rec, COLLECT(DISTINCT friend.username) AS recommendedBy, AVG(r.value) AS friendAvgScore
ORDER BY SIZE(recommendedBy) DESC, friendAvgScore DESC
LIMIT 10;
```

---

## Security Features

* **Authentication:** The user service owns registration and login and issues bearer JWTs. The gateway validates the token and checks that the account still exists and is enabled on protected requests.
* **Trusted identity propagation:** The gateway strips client-provided `X-User-Id` and `X-User-Role` headers, sets them from the validated token on protected requests, and forwards the bearer token to the service.
* **2FA (Two-Factor Authentication):** Time-based One-Time Password (TOTP) support compatible with Google Authenticator / Authy.
* **Password Policy:** Enforces minimum length, uppercase, lowercase, numeric, and special characters hashed with BCrypt.
* **HTTPS:** TLS encryption configured via reverse proxy.

### Authentication API

Authentication is exposed through the gateway. See the [frontend setup](frontend/README.md#login-and-registration) to run the login and registration screens locally. `JWT_SECRET` and `INTERNAL_API_KEY` must be set to strong, distinct shared secrets for the user service and gateway (the JWT secret must be at least 32 bytes).

```http
POST /users/auth/register
Content-Type: application/json

{"email":"ada@example.com","username":"ada","password":"Example-Password9"}
```

```http
POST /users/auth/login
Content-Type: application/json

{"email":"ada@example.com","password":"Example-Password9"}
```

Registration returns HTTP `201` and the profile (`id`, `username`, `email`, `role`, `twoFactorEnabled`). Login returns `token`, `tokenType` (`Bearer`), and `expiresIn` (seconds), or — when 2FA is enabled — `{"twoFactorRequired":true,"challengeToken":"..."}`. Send `Authorization: Bearer <token>` to `GET /users/me` and other protected gateway endpoints. Invalid submissions return `400`, incorrect credentials return `401`, and a duplicate email or username returns `409`. The user service's `/internal/users/{id}` lookup is protected by `X-Internal-Api-Key` and is intended only for the gateway.

#### Two-Factor Authentication (TOTP)

Users manage 2FA from **Account → Account security** (`/account/security`), or through the API:

| Method and path | Request | Success |
| --- | --- | --- |
| `POST /users/auth/2fa/verify` | `{"challengeToken":"...","code":"123456"}` (public) | `200` `{token, tokenType, expiresIn}` |
| `POST /users/me/2fa/setup` | — | `200` `{secret, otpauthUri, qrCode}` (PNG data URI) |
| `POST /users/me/2fa/enable` | `{"code":"123456"}` | `200` `{recoveryCodes:[...]}` (shown once) |
| `POST /users/me/2fa/disable` | `{"password":"...","code":"123456"}` | `204` |

How it works:

1. **Enrollment:** `setup` generates a random 160-bit Base32 secret, stores it AES-256-GCM encrypted on the `User` node, and returns an `otpauth://totp/Neo4flix:<email>?...` URI plus a QR code. The user scans it with Google Authenticator, Authy, 1Password, or any TOTP app and confirms a 6-digit code. `enable` verifies the code, marks the account as protected, and returns 8 single-use recovery codes (only BCrypt hashes are stored).
2. **Code generation:** both the app and the server compute `HMAC-SHA1(secret, floor(unixTime / 30))`, then dynamically truncate the digest to a 6-digit code — the standard RFC 6238 TOTP algorithm. Codes therefore change every 30 seconds and never travel over the network during setup.
3. **Login:** after a correct password, an account with 2FA enabled receives a short-lived **challenge token** (`purpose: "2fa"`, 5 minutes) instead of an access token. This token has no role claim and is rejected by the user service, gateway, and downstream services, so it cannot be used to call any API. `POST /users/auth/2fa/verify` accepts a code from the current ±1 time step (3-step window for clock drift) or an unused recovery code, then issues the real access token.
4. **Replay protection:** the server records the last accepted TOTP time step on the user; a code from that step (or earlier) is rejected. Recovery codes are removed from the account when used.
5. **Disabling:** turning 2FA off requires the account password and a valid authenticator or recovery code.
6. **Configuration:** set `TWO_FACTOR_ENCRYPTION_KEY` (≥32 bytes, defaults to `JWT_SECRET`) to encrypt stored TOTP secrets, and optionally `TWO_FACTOR_ISSUER` (default `Neo4flix`) as the label shown in authenticator apps.

See [docs/two-factor-authentication.md](docs/two-factor-authentication.md) for the full flow, security model, API contract, and implementation walkthrough.

---

## Useful Commands

```bash
# View logs for a specific service
docker compose logs -f recommendation-service

# Stop all containers
docker compose down

# Reset database and volumes
docker compose down -v
```
