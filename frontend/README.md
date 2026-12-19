# Neo4flix UI

Start the backend and its API gateway, then run `npm ci` and `npm start` from this directory and open <http://localhost:4200>. Development builds use `src/environments/environment.ts` (`http://localhost:8080`), while production/deploy builds use `src/environments/environment.development.ts` (`/api`, proxied by Apache in Docker).

| Route | Data source |
| --- | --- |
| `/` | The first movie from `GET /movies` is featured above the paginated catalog |
| `/search` | Title/description keyword, genre, and release-year filters backed by paginated `GET /movies` and `GET /movies/genres` |
| `/movies/:id` | Public movie details and catalog score; signed-in viewers get `GET /ratings/movie/:id/summary` and a watchlist toggle |
| `/movies/:id/rate` | Pre-filled personal score; create, update, or remove a rating in half-star steps from 0.5 to 5 |
| `/ratings` | Paginated `GET /ratings/me`; edit or remove ratings |
| `/watchlist` | `GET /watchlist`; open or remove saved movies. Add movies from their details page |
| `/login`, `/register` | `POST /users/auth/login`, `POST /users/auth/2fa/verify`, `POST /users/auth/register`, and `GET /users/me` |
| `/account/security` | Enroll or disable TOTP two-factor authentication via `/users/me/2fa/*` |

For movie and library screens, run `./gradlew :movie-service:bootRun` and `./gradlew :rating-service:bootRun` from `backend/` in addition to the user service and gateway below. See the [ratings and watchlist API](../backend/rating-service/README.md) for the HTTP contract. Friend sharing and recommendations still show an unavailable state.

Opening a movie from the home catalog or filtered search keeps that list in the current tab. Browser Back and the movie’s **Back to catalog** or **Back to search results** link restore the loaded cards and scroll position. Changing filters or refreshing the tab fetches fresh results.

### Login and registration

Run Neo4j (`docker compose up -d neo4j` from the repository root), then run `./gradlew :user-service:bootRun` and `./gradlew :api-gateway:bootRun` in separate terminals from `backend/`. The services need the same `JWT_SECRET` and `INTERNAL_API_KEY`; configure `JWT_EXPIRATION_MINUTES` and the Neo4j connection for the user service. The gateway allows the Angular development origin `http://localhost:4200` by default.

Open `/register` to create an account. Registration returns a profile (HTTP 201), then the login form opens with the email filled in. `AuthService` sends the credentials and loads `/users/me` before saving the issued token. The HTTP interceptor adds the bearer token to subsequent gateway requests, reports API errors, and clears a rejected session. Reloading restores the profile; **Account → Log out** removes the token.

### Artwork-driven themes

The palette comes from whichever image is marked as the page’s **lead artwork**. The home hero uses its backdrop first; the movie page uses its poster first. Thumbnails never compete to set the page colors.

1. **Sample the image.** [`ArtworkTheme`](src/app/feature/theme/artwork-theme.ts) draws the lead image onto a 40×40 canvas. Only 1,600 pixels are needed; if the image fails to load or the browser cannot read it, the current palette stays in place.
2. **Find meaningful colors.** [`posterPalette`](src/app/feature/theme/poster-color.ts) skips transparent pixels, deep muted shadows, near-white highlights, and nearly gray pixels. It groups the rest into 24 hue buckets. Area matters most, vivid pixels get a small extra vote, and adjacent buckets contribute across boundaries (including 359°/1° red). A bucket needs 1% of the opaque pixels itself and 3% with weighted neighbors. The representative is the **actual sampled pixel nearest the bucket’s average**, so it retains the artwork’s saturation and brightness.
3. **Assign three roles.** The strongest family becomes the base. The sampler looks for two more real families roughly 30° apart from it and each other (22.5° is sufficient when lightness differs by at least 25 percentage points). Among qualifying combinations, a bright, colorful hue that differs from the base is preferred for the accent; the strongest remaining distinct family provides support. Only missing roles are generated:

   | Meaningful colors | Result |
   | --- | --- |
   | Three or more | Three sampled swatches. For a blue ocean, teal water and amber sunset: blue base, teal support, amber accent. |
   | Two | Keep both. A second hue less than 90° from the base is support; a more distant one is the accent. Generate only the remaining role. |
   | One | Keep the sampled base. Generate muted support 40° back on the wheel and an accent 180° opposite. |
   | None | Use neutral gray/slate and the emerald brand accent. This also applies if fewer than 4% of opaque pixels are colorful. |

4. **Use the palette by role.** In [`styles.scss`](src/styles.scss), `--poster` gives dark surfaces a 4–12% base tint. `--poster-support` colors glows, borders, and selected filter outlines. `--poster-accent` is the original fill on primary buttons. Button text uses whichever of black or white has better contrast. Links and focus rings use a lighter version of the accent only when needed on dark surfaces. Rating stars and error messages keep their own colors.
5. **Remember all three together.** [`remembered-theme.ts`](src/app/feature/theme/remembered-theme.ts) stores the palette in `sessionStorage`. Recommendations, Watchlist, and My Ratings inherit it, including after a same-tab reload. A cached Home view reapplies its own hero palette on Back. Existing one-color sessions are upgraded; a fresh tab starts with the emerald brand theme.

To give a new screen a lead image, use `appArtworkTheme` with `[artworkSource]`, or pass `[lead]="true"` to `app-movie-poster`.

Run `npm run build` for a production build and `npm test -- --watch=false` for the unit tests.
