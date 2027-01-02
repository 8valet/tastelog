# Architecture

Tastelog uses Next.js App Router, React, TypeScript, Supabase Auth/Postgres, Zod validation, and Radix Select. See `package.json` and the committed lockfile for exact dependency versions.

## State and privacy

One allowlisted owner has a versioned JSONB aggregate containing works, collection records, diary entries, ordered lists, and request IDs. `library_state` holds the private aggregate; `library_public` holds the visitor projection; `library_owners` holds the owner allowlist; `library_trakt` holds encrypted tokens and pending review state.

Saves atomically update private state and the public projection, with a revision check against concurrent edits. Request IDs make retries idempotent. Private notes, progress/platform/hours, removed data, and private import provenance do not enter the visitor projection. A public list can reveal a title's metadata without exposing its private collection record.

Authorization happens in route/server code and independently through database row policies. The app uses the owner session and publishable key, never a service-role key. Supabase verifies the user before owner access. Writes use server validation and same-origin checks.

The canonical document is bounded to 5,000 works/records, 20,000 diary entries, and 1,000 lists. An additive, RLS-protected read model maintains indexed works, diary events, lists, and overview metadata in the same transaction as canonical saves. PostgreSQL performs collection filtering, sorting, counts, and 24-title pagination. Initial pages read a lightweight preview without loading the canonical JSONB document; full owner snapshots are fetched only when needed for edits, settings, backups, and Trakt operations. Individual title details fetch one work and record. URL-driven browsing caches only requested pages. The preview preserves canonical title and record order for roulette and other UI flows. Further reducing the initial preview would require database-backed aggregates and per-view data loading.

### Visitor reads and saved history

`preview=visitor` restricts page, browse, detail and snapshot reads to the public scope even in an owner session. Owner-only operations still verify authentication independently. The publication boundary is `publishState` and its field allowlists in `lib/library/public-fields.ts`. Only the resulting document feeds the public indexes. `projectPublicLibrary` reduces an already published payload.

| Explicitly shared item | Information visible to visitors |
| --- | --- |
| Any referenced work, including a list-only title | Stable ID, category, title, aliases, format, year, poster, genres, episode and season counts, summary, catalog name, catalog ID and source link |
| Collection entry | Status, rating, favorite rank, `addedAt` and `updatedAt`. Compatibility fields for notes, platform, hours and progress have empty or neutral values. |
| Diary entry | Activity, date, rating, review text, spoiler flag, season, episode range, `createdAt` and `updatedAt`. A spoiler warning does not restrict access to the text. |
| List | Name, description, ordered work IDs and `updatedAt` |
| Published profile | Explicit snapshot of name, bio, local avatar, layout, accent and optional public category order. An approved featured shelf adds a public list ID, caption and up to five record IDs. Right now adds up to five active record IDs. |

Item IDs, work references, public visibility and null deletion markers support links and ordering. Favorite rank and timestamps preserve existing sorting. Overview picks include only published collection records. Public snapshots omit mutation request IDs and private event source fields. Imported diary entries retain a stable local ID with a `trakt:` prefix and a digest. That prefix identifies the import service. The raw source event ID, account key and imported timestamp stay private. Workspace `preferences.visibleTypes` are independent of the optional `publishedProfile`. Private workspace categories, layout, accent, enabled home sections and the profile draft live in `preferences`. The device rating scale stays local. Guest HTML, social tags and visitor preview read only published profile fields. Hiding categories changes presentation, with direct URLs, sharing, backups and game imports preserved. A custom multi-category view filters the already loaded preview before paging. The indexed query still serves ordinary collection pages and explicit list and category links. No preferences are inferred from activity. A private restore keeps preferences and omits the public profile snapshot. The review includes the profile in its public count.

The web log command can specify `collectionEffect: "unchanged"` for an existing active record. It adds the event without touching the work, record or collection ranking. The private `diaryOnly` marker survives edits and version 2 backups. Visitor events omit it. Omitting the command option preserves the existing update behavior for older clients, including the Steam companion.

## Personalization

Bookshelf and Monochrome are the defaults for new and existing libraries with no appearance settings. The workspace and published profile have independent layout and color choices. Bookshelf collects favorites from different categories on a single shelf. Spotlight highlights up to five titles, prioritizing approved featured picks on public profiles. Journal groups recent diary entries by activity and hides spoiler text. Where there are no entries, it can show recent collection updates. The owner can hide the diary section to keep its entries off the overview. Layouts use only the current view’s visible categories and records.

Use Settings → Workspace to choose a private layout, optional accent, categories and home sections. Reset workspace stages defaults until Save workspace is pressed. Settings → Profile keeps private drafts separate from the live snapshot. Publish profile approves the displayed fields. Unpublish profile clears the public snapshot and its pins while preserving the private draft and independently shared records, lists and diary entries.

A featured shelf uses only titles in a public list that also have a public collection record. Right now requires active public records. The order and caption are explicit. The command handler prunes invalid pins on every save, including imports and restoration. Making a record public again never reinstates a revoked pin on its own. Review shared items in Settings → Sharing to manage the individual items.

These optional fields use migration 9 and version 2 backups. Upgrade every reader and writer before using the expanded fields. Keep a paired pre-upgrade backup as described in [Setup](setup.md).

## Mobile collection

At 760 CSS pixels and below, Library opens all statuses. The category menu follows the existing workspace or published category order. Search, status, sorting and other filters use the same URL and browse path as desktop. An explicit `viewMode` in a link takes priority over the local layout. Choosing a new layout on a phone clears that explicit mode.

The phone layout defaults to Cover grid. Only the display choice (`grid` or `list`) is stored in `tastelog.mobile.collection` in browser storage. If storage is blocked the choice lasts for the current screen session. Desktop ignores this key. The choice is independent of the home layout, sharing, backups and library revisions.

## Adding a category

1. Define its permanent storage key in `lib/library/media.ts` and supply labels, actions, diary semantics, artwork dimensions, statistics and ordering. Keep existing URL and status keys stable. A navigation group does not grant access or change duplicate matching.
2. Register a server-side adapter in `lib/library/catalog.ts` with an ID validator, stable prefix, availability check, search and details. Validate normalized works and requested identities. TMDB, MyAnimeList and IGDB use numeric IDs. Steam AppIDs have their own resolution path.
3. Review new fields for publication, indexes, backup versioning, legacy decoding, capacity and rollback. Missing overview categories start with empty picks. Unknown categories fail validation. Test a complete manual and catalog workflow before exposing a new category. Books and Music are separate registered categories.

## Source map

| Area | Path |
| --- | --- |
| Public/admin entry points | `app/(en)/library/page.tsx`, `app/(en)/admin/library/page.tsx` |
| Main UI and management | `app/(en)/library/library-app.tsx` |
| Controls and artwork | `controls.tsx`, `cover.tsx` in the library directory |
| Canonical styles | `library-base.css`, `library-additions.css` |
| Statistics and roulette | `library-stats.tsx`, `library-roulette.tsx`, `lib/library/roulette.ts` |
| Model, commands, projection and backups | `lib/library/model.ts`, `lib/library/projection.ts` |
| Search and review | `lib/library/text.ts`, `discovery.ts`, `catalog-repair.tsx` |
| Storage/auth/HTTP | `lib/library/server.ts`, `http.ts`, `proxy.ts` |
| Catalog and Trakt adapters | `lib/library/catalog.ts`, `trakt*.ts` |
| API routes | `app/api/library/` |
| Presentation settings and overview layouts | `lib/config.ts`, `lib/library/preferences.ts`, `home-layouts.tsx`, `owner-home.tsx`, `public-home.tsx` |
| Database | `supabase/migrations/` |
| Isolated fixtures | `tests/fixtures/`, `scripts/library-test-server.mjs` |

## Books and reading data

An edition has its own local work ID. The work stores its format, ordered authors, optional publisher, edition label, normalized ISBN and length. The work and edition IDs returned by Open Library are references only. A link never changes the local ID or merges records. Other categories, including Manga & Comics, cannot be reclassified as books.

Print positions are whole pages, ebook positions are percentages and audiobook positions are whole seconds. A position can be unknown. The dedicated reading command updates the private position and quotes without changing the shared record timestamp. An incompatible edition edit requires explicit confirmation before clearing a position. Quotes and notes survive the edit. JSON backups contain private reading data. CSV appends bibliographic fields only.

Set or disable one private yearly target in Settings → Reading. The goal counts dated completion events, including rereads, by calendar year. It also shows a separate count of distinct edition IDs. Removing or redating an entry changes the count. Mark Read without a date changes collection status only. The existing shared-record diary confirmation still applies.

Migration 10 updates the indexed key in each scope using title, aliases and authors. The book catalog search response contains edition candidates under `editions`. Other catalogs still return `works`. The games-only Steam summary and wishlist endpoints retain their contracts.

## Music and listens

A Music work represents an album, artist or track. Credit names and ordered track titles are display metadata. Saving a track from an album creates one independent work and an owner-only parent reference on the record. Removing an album never removes or republishes its tracks. Ownership formats and links to saved albums never enter visitor records. MusicBrainz entity links are separate from local identities. Migration 11 updates each index in its own visibility scope and applies type filtering before pagination.

A listen is a dated or undated diary entry for a track or album. The collection rating changes only if selected. Local file imports create private diary-only entries with opaque event IDs. The private source and play ID pair deduplicates even deleted events, independently of the request retry window. The server rechecks revision, calendar range, active matches, count and restore capacity. Private JSON backups retain those identities. CSV excludes provenance and ownership. No background polling or remote writes occur.

Upgrade all readers and writers together. Older builds cannot decode music documents. To roll back after saving Music, restore the paired pre-upgrade application and database backup. Keep a separate copy of new data for later review.

## Tests

Unit/model/database tests exercise privacy, RLS, concurrent writes, backup round trips, ratings, search, review, and roulette selection. PGlite runs the real migrations against a synthetic local Auth schema.

Playwright starts a separate local synthetic auth/database service on 3212 and the app on 3211 with `.next-library-tests`. The application contains no fixture mode or auth bypass. Fixtures are not imported by application code. The tests exercise owner and visitor behavior, recovery, desktop/phone controls, reduced motion, and mocked Trakt review. No real account settings or collections are used.

Run `npm run test:library:e2e -- books.spec.mjs` to exercise manual entry with the book catalog disabled. Repeat with `LIBRARY_BOOKS_FIXTURES=1` in the test environment to exercise edition linking and service failure against a synthetic Open Library transport.

Original import scripts, private migration material, curated suggestions, deployment history, personal poster mappings, and unrelated portfolio code are excluded from this repository.

## Roadmap additions after Phase 6

### Ownership and presentation

The owner document remains authoritative. New optional preferences hold private defining IDs and annual entry targets. A published profile can carry separately approved public IDs and one reviewed recap. `currentProfile` revalidates references against the current document on every write and public projection. Removing public eligibility removes the shared ID. A count change clears the approved recap. A private restore removes the entire published profile. Owner choices and publicity are independent, so use **Unshare favorites** to retract an approved shelf.

List ranks use the order of the stored IDs. Captions inherit the list audience and must refer to current members. A public list can disclose catalog metadata with no public collection record. Membership removal prunes captions. A cross-ID catalog repair discards the old title's aliases from the replacement and drops any caption on the replaced ID. Keep an export before repair. A same-ID change edits the shared metadata in place.

Browser-local preferences control landing, display density, hidden browsing scores and optional integration grants. They stay outside the owner backup. Use separate browser profiles on shared devices. The collection keeps URL filters and server pagination. The diary groups local calendar dates and separates unknown dates. The optional calendar and memories use dated events.

### Providers and private analysis

- [Capability definitions](../lib/library/connectors.ts) distinguish available, simulated and unavailable actions. A preference cannot grant an unsupported action. Existing catalog and Steam integrations retain their own authorization. The new grants do not authorize them.
- The [browser popup](../companion/) stores the installation origin locally and validates the active URL on submission. The [share target](../app/%28en%29/admin/share/route.ts) accepts one supported form link within 5,000 bytes. Neither route fetches user URLs. Both lead to the existing owner preview. No write is implied by navigation.
- The [listener adapter](../lib/library/listener.ts) validates the expected user and rolling window, rejects household data, and replaces one in-memory report. Its transport must honor cancellation. Sample refresh is tab-local and optional. Saving a track requires a separate command. No audio is handled.
- [Suggestions](../lib/library/recommend.ts) rank eligible local items using explicit tags, genres, history and personal estimates. Known duration is mandatory for time-limited results. [Memories](../lib/library/memories.ts) count dated logs, distinct IDs and additional entries separately. Episode ranges are inclusive. Session time comes from explicitly logged minutes. Lifetime imports, current page position and provider totals contribute no new activity. A first recorded event describes library history only.
- [Community](../app/%28en%29/library/community.tsx) starts disabled. An owner can explicitly start a temporary component with fictional data. There is no social schema, signup, remote transport or delivery mechanism.

### Storage and rollback

These additions reuse the existing eleven migrations and version 2 backup envelope. They require coordinated deployment of readers and writers that understand the optional fields. No table alteration or automatic data conversion is needed from Phase 6. Preserve a paired application revision, database backup and JSON export before upgrading. Test private restoration and anonymous reads in a disposable installation. Before reverting, export recent changes separately and restore the matching older app and pre-upgrade database together. An old strict reader can reject new fields. Restoring an older snapshot omits subsequent edits.

Current bounds are 5,000 works, 20,000 events and 1,000 lists. The browser accepts a backup file up to 64 MB. Its JSON restore request is bounded to 32 MB with a 6 MB upload cap. Compression begins at 4 MB. These are decimal units. Row limits alone cannot guarantee recoverability. Benchmark real hosting limits with synthetic data before increasing them. Keep large history outside the aggregate until a paged import, consistency, retention and recovery strategy has been tested.
