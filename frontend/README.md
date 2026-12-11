# Neo4flix UI

Start the backend and its API gateway, then run `npm ci` and `npm start` from this directory and open <http://localhost:4200>. The gateway defaults to `http://localhost:8080`; configure it in `src/environments/environment.ts`.

| Route | Data source |
| --- | --- |
| `/` | The first movie from `GET /movies` is featured above the paginated catalog |
| `/search` | Title, genre, and release-year filters backed by `GET /movies` and `GET /movies/genres` |
| `/movies/:id` | Full artwork, metadata, and community scores from `GET /movies/:id` |
| `/login`, `/register` | `POST /users/auth/login`, `POST /users/auth/register`, and `GET /users/me` |

Watchlists, personal ratings, friend sharing, and recommendations show an unavailable state until their APIs are implemented. The home feature has a TODO to use the signed-in user's top recommendation when it can be fetched.

### Login and registration

Run Neo4j (`docker compose up -d neo4j` from the repository root), then run `./gradlew :user-service:bootRun` and `./gradlew :api-gateway:bootRun` in separate terminals from `backend/`. The services need the same `JWT_SECRET` and `INTERNAL_API_KEY`; configure `JWT_EXPIRATION_MINUTES` and the Neo4j connection for the user service. The gateway allows the Angular development origin `http://localhost:4200` by default.

Open `/register` to create an account. Registration returns a profile (HTTP 201), then the login form opens with the email filled in. `AuthSession` sends the credentials and loads `/users/me` before saving the issued token. The HTTP interceptor adds the bearer token to subsequent gateway requests, reports API errors, and clears a rejected session. Reloading restores the profile; **Account → Log out** removes the token.

### Artwork-driven themes

The home hero and movie details use artwork returned by the movie API. The `appArtworkTheme` directive samples the lead image into a 40×40 canvas. `theme/poster-color.ts` finds its dominant hue; the `--poster` CSS token then colors surfaces, accents, buttons, borders, and focus rings. Grid thumbnails do not override the page theme. Use `appArtworkTheme` with `[artworkSource]` on a lead image, or pass `[lead]="true"` to `app-movie-poster`.

Run `npm run build` for a production build and `npm test -- --watch=false` for the unit tests.
