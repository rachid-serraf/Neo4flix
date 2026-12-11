# Neo4flix UI

Run `npm ci` and `npm start` from this directory, then open <http://localhost:4200>.
The Angular UI runs independently of the backend.

| Route | UI preview |
| --- | --- |
| `/` | Switch featured artwork and browse the complete sample catalog |
| `/login`, `/register` | Sign-in and registration forms |
| `/search` | Quick search, genre, release year, and date-range fields |
| `/movies/:id` | Synopsis, release date, genres, runtime, average rating, and library actions |
| `/ratings`, `/movies/:id/rate` | Personal rating history and a new/edit star picker |
| `/recommendations` | Sample personalized picks, match reasons, and filters |
| `/watchlist` | Saved-film layout |
| `/movies/:id/share` | Friend picker and optional recommendation note |
| `/states` | Loading, empty, and error layouts |

Pages are grouped by feature under `src/app/`. Shared navigation and page layouts live in `layout/`; poster and card components live in `catalog/`. `catalog/movie-previews.ts` contains the sample films, ratings, watchlist, and recommendation examples.

The forms and collections are presentation previews. Navigation, field selections, watchlist checkboxes, and the star picker can be tried locally. Authentication, persisted ratings and watchlists, result filtering, and sending recommendations are left for the API integration. Credentials are never submitted or saved.

### Artwork-driven themes

Select **Crimson Noir** in the home page’s **Poster palette** control to try a red theme. The `appArtworkTheme` directive samples the lead image into a 40×40 canvas. `theme/poster-color.ts` finds its dominant hue; the `--poster` CSS token then colors surfaces, accents, buttons, borders, and focus rings. Grid thumbnails do not override the page theme. Neutral or unreadable images get a neutral palette. To theme a future page, place `appArtworkTheme` on its lead image (or pass `[lead]="true"` to `app-movie-poster`).

The export’s image URLs require a Google sign-in. The hero, featured poster, and avatar use crops of its bundled dashboard reference; the remaining posters are local illustrations in `public/artwork/`. The three design-system fonts are bundled in `src/fonts/`, with licenses in `public/font-licenses/`.

Run `npm run build` for a production build and `npm test -- --watch=false` for the unit tests.
