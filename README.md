# TasteLog

[![CI](https://github.com/8valet/tastelog/actions/workflows/ci.yml/badge.svg)](https://github.com/8valet/tastelog/actions/workflows/ci.yml)

[Development roadmap](docs/product-roadmap.md) · [Release checks](docs/release-readiness.md) · [Integration boundaries](docs/provider-review.md)

Your taste, logged. A self-hosted personal library for movies, TV, anime, manga, comics, books, games, and music.

Keep a collection, rate titles with half stars, write a diary, organize lists, and choose what to watch, read, or play next. Each installation belongs to one owner. Visitors see only the titles, diary entries, and lists you choose to publish.

![TasteLog daily shelf with fictional favorites and recommendations](docs/screenshots/tour.png)

## Choose how to start

| I want to… | Start here | What gets saved |
| --- | --- | --- |
| Look around in a browser | Download [demo.html](docs/demo.html) and open it offline | This small sample resets on reload |
| Try the full app | Run `npm run try` in a fresh checkout with Node.js 24+ and npm | The local trial discards changes on shutdown |
| Keep my own library | Follow the [guided installation](docs/guided-install.md#start-a-new-library) with a dedicated Supabase project | Titles and notes persist and start private |
| Update an existing library | [Back up and review the upgrade](docs/guided-install.md#upgrade-an-existing-library) first | Keep your owner account and migration history |

The local trial installs dependencies if needed, prints a sample sign-in and opens up 44 fictional titles in seven categories. Keep it on localhost with sample data only. Press Ctrl+C to end the trial. Run `npm run tour` for the [product tour](docs/index.html) and a recording of the full app.

**Keeping your library?** One owner manages each installation. Supabase handles sign-in and storage with or without Docker. You can add titles manually and import supported files without catalog keys. The [Android app](android/native/README.md) connects to your installation over HTTPS.

[Run a seven-day trial](docs/private-beta.md#try-it-over-seven-days) · [Try the empty-library walkthrough](docs/private-beta.md) · [Import a collection](docs/migration.md)

[Watch the short demo](docs/demo.gif) · [Phone layout](docs/screenshots/phone.png) · [Title details](docs/screenshots/title.png) · [WebM recording](docs/demo.webm) · [Setup guide](docs/setup.md) · [Contributing](CONTRIBUTING.md)

## Features

- [Harbor and Stremio](docs/watch-apps.md) support pasted title links, an optional Quick Add shortcut and a device preference for opening films, series and anime. Each save stays under your control.

- [TasteLog Native](android/native/README.md) is the optional Kotlin and Jetpack Compose app. Try the offline demo or connect to your own HTTPS installation for the Bookshelf, cover grid, diary and private offline edits. The [original Android client](android/README.md) remains separate.

- [Quick Add and progress](docs/quick-add.md) lets you preview a catalog link, log an episode range, track a playthrough or update reading and listening progress from Continue.

- New libraries start with Movies, TV shows, Anime and Games. Add Books, Manga & Comics or Music, or hide and reorder any category in **Customize library**. [Category settings](docs/setup.md#choose-your-categories) leave saved titles, imports and sharing unchanged.
- [Install TasteLog on your phone](docs/phone-app.md) and choose Bookshelf, Spotlight or Journal in **Settings → Appearance**. When the connection drops, you can browse titles already loaded in the open tab and confirm a pending progress update after reconnecting.
- On phones, open **Library** and tap the heading to change categories. **Filters** lets you switch from the default **Cover grid** to **Reading list**. Your browser remembers that choice across categories. Desktop views stay independent.
- Add print books, ebooks and audiobooks by hand or use [optional Open Library lookup](docs/integrations.md#books). Search by author, track your position, keep private quotes and set a reading goal.
- Keep albums, artists and tracks separately. Log repeat listens, review monthly plays and track private ownership formats. [Music setup and local history](docs/integrations.md#music) are optional.
- Search, genre/status/rating/year filters, sorting, and shareable view URLs.
- Choose half stars on a five-star scale or whole points out of ten. Current ratings and diary ratings stay separate.
- Diary entries, reviews, favorites, ordered lists, and recoverable removal.
- **Today in your library** brings back anniversary entries and rotating favorites, suggests something to finish and helps match a plan to your mood and time. My insights shows your yearly activity, diary milestones and a downloadable image with category counts.
- [Migration center](docs/migration.md) previews Letterboxd and Goodreads CSV files, MyAnimeList XML and custom spreadsheets. Import reviewed rows privately and undo the batch until the next edit.
- **Pick for me**: a spinning poster reel that fairly picks from your planned titles.
- Optional TMDB, MyAnimeList, and IGDB catalog search, using your own credentials.
- Optional [Steam companion API](#steam-companion-api) for game status, ratings and private wishlist imports.
- Optional Trakt connection with explicit watch-history review and private imports.
- Full JSON backups and restore, plus collection CSV export.
- Owner login through Supabase, with separate private and public database documents plus transactionally maintained indexed read tables.
- Keyboard controls, reduced motion, and responsive phone layouts.

New libraries start empty. The tour images use 44 fictional titles. The walkthrough recording uses seven. Both use disposable accounts and built-in illustrations. You can add private samples during setup or start with your own titles.

## Quick start

Use Node.js 24 or newer and npm from a checkout with the [guided installer](docs/guided-install.md). Create a Supabase project, disable public and anonymous signups and create one confirmed owner. For an existing library, follow the [upgrade instructions](docs/guided-install.md#upgrade-an-existing-library) first.

```sh
npm ci
npm run setup
npm run doctor
npm run dev
```

For a guided Docker installation, run `npm ci` and then `npm run self-host`. This checks Compose, offers a database preview and asks separately before database changes and container startup.

Review the migration plan in setup and confirm it before starting the app. You can also use [Docker Compose](docs/guided-install.md#run-the-app) or follow the [manual SQL instructions](docs/setup.md). Supabase provides authentication and storage in both cases. Catalog APIs and Trakt are optional.

Open [the owner workspace](http://localhost:3000/admin/library). Start empty or choose **Try a sample library**. The sample entries are private. Check the [visitor view](http://localhost:3000/library) in a signed-out browser.

Use **Search library** or **Ctrl / Cmd + K** to find titles across visible categories. Open a cover for details. For quick edits, use the actions button, right-click or press and hold a collection cover. Settings groups appearance, library choices, profile, privacy, integrations and backups.

[See the first-run screen](docs/screenshots/welcome.png)

![Pick for me with fictional sample covers](docs/screenshots/roulette.png)

## Configuration

| Variable | Purpose | Required |
| --- | --- | --- |
| `NEXT_PUBLIC_LIBRARY_NAME` | Library title; defaults to Tastelog | No |
| `NEXT_PUBLIC_LIBRARY_DESCRIPTION` | Short description beneath the title | No |
| `SITE_URL` | Absolute origin, such as `https://library.example.com` | Set for production |
| `NEXT_PUBLIC_SUPABASE_URL` | Your Supabase project URL | For saving |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Your Supabase publishable key | For saving |
| `LIBRARY_OWNER_ID` | UUID of your allowlisted Auth user | For saving |
| `TMDB_READ_TOKEN` | Movie and TV catalog access | No |
| `MAL_CLIENT_ID` | MyAnimeList anime catalog access | No |
| `TWITCH_CLIENT_ID`, `TWITCH_CLIENT_SECRET` | IGDB game catalog access | No |
| `TRAKT_CLIENT_ID` | Trakt application client ID | No |
| `TRAKT_REDIRECT_URI` | Your HTTPS origin + `/api/library/trakt/callback` | With Trakt |
| `TRAKT_ENCRYPTION_KEY` | Stable 32-byte key encoded as 64 hex characters | With Trakt |

Keep provider secrets on the server. Only presentation settings and the Supabase URL/publishable key use `NEXT_PUBLIC_`. No Supabase service-role key is needed. Rebuild after changing public settings.

See [catalog and Trakt configuration](docs/integrations.md), [deployment](docs/deployment.md), and [architecture](docs/architecture.md).

## Steam companion API

These routes require an authenticated library owner. A separate client supplies Steam AppIDs. TasteLog does not poll Steam or change your Steam wishlist.

- `GET /api/library?steam=summary` returns game identifiers, titles, aliases and the fields needed for the status row. It reports whether a note exists and omits the note text and diary.
- `GET /api/library/catalog?type=games&steamAppId=123` checks a single AppID against the [IGDB catalog](docs/integrations.md). Ambiguous matches require review.
- `POST /api/library/steam/wishlist` accepts a same-origin preview such as `{"action":"preview","appIds":[123]}`. To import, send `action` set to `apply`, the preview's `revision`, a unique `requestId` and an `items` array of up to 25 selected `{appId, workId}` pairs. Use the same request when retrying a timeout. Refresh the preview after a 409 and respect `Retry-After` on a 429.

Imports add new games privately. They leave existing and removed titles alone. Editing a shared game can change its public rating or status, even when the accompanying note or diary entry is private. Restoring a removed collection entry requires an explicit action in **Recently removed** and starts it private.

## Try a private beta locally

Use a separate clean checkout and run `npm ci`. Choose one local trial.

- Run `npm run beta:local` for an empty library with a [guided walkthrough](docs/private-beta.md).
- Run `npm run beta:local -- --samples` to [browse 44 private examples](docs/private-beta.md#explore-a-populated-library) across all seven categories.

Use the address and fictional sign-in printed by the launcher. Keep the trial on your machine. Its database disappears when you stop it.

## Development

TasteLog is the canonical source for future reusable library development. See the
[planned release and review record](docs/development-plan.md) and the
[controlled portfolio update process](docs/portfolio-updates.md). Features are
being collected for one planned release; its final scope and version are pending.

```sh
npm test                    # Model, database, privacy, backup and integration logic
npm run lint
npm run typecheck
npx playwright install chromium
npm run test:library:e2e     # Isolated browser flows on ports 3211/3212
npx playwright install firefox webkit
npm run test:library:engines # Selected flows across three engines on ports 47311/47312
npm run build
npm start
npm run check:release        # Scan tracked release files for excluded material
npm run test:compose         # Optional local container and PostgreSQL rehearsal
```

The browser fixture runs its own synthetic authentication service and PGlite database. It never connects to your Supabase project or live catalog APIs. Test credentials are deliberately fake and are used only by the separate test process. Test results do not prove live provider availability or email delivery.

To exercise Steam matching and imports offline, set `LIBRARY_STEAM_FIXTURES=1` for `npm run test:library:e2e -- steam.spec.mjs`. The default run covers installations without an IGDB configuration.

Run `node scripts/record-demo.mjs` separately from Playwright to refresh the documentation screenshots, GIF and WebM. It starts a temporary database and records the private sample library. The browser blocks external requests during capture.

Edit `app/(en)/library/library-base.css` and `library-additions.css` for styling. `npm run build:library-css` compiles them into `library.css`; production builds run it automatically. The `(en)` route group organizes files and does not appear in URLs.

## Scope

TasteLog supports one owner per installation. Each owner supplies a database and optional catalog credentials. Public signup and automatic tracker sync are outside this release. Trakt imports require review and never write back. Review CSV and MyAnimeList XML imports before saving. Use a full JSON backup to transfer an entire TasteLog library.

The library supports up to 5,000 titles, 20,000 diary events and 1,000 lists. See [backup and restore limits](docs/setup.md#backups) before restoring a large library.

## License and credits

Application code is [MIT licensed](LICENSE), copyright 2026 [8valet](https://github.com/8valet). Third-party providers, metadata, posters, and trademarks retain their respective rights and terms; the MIT license does not grant rights to their content. The bundled Trakt logo is provider attribution artwork, not original application art. See [third-party notices](THIRD_PARTY_NOTICES.md).

TasteLog began as a personal portfolio library. This project keeps its reusable features separate from any owner's branding, records and deployment.
