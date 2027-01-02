# Connector review and live verification gates

This review covers TasteLog’s side of the exchange. No live account, app handler, server, watchlist or listening history was tested. Host and version differences matter. Treat the examples as synthetic contract fixtures. Keep each capability off until its owner opts in.

## Boundaries

| Capability | Smallest useful exchange | Permission and recovery |
| --- | --- | --- |
| Metadata | Catalog, media kind, stable ID | Look up through a configured catalog adapter. Preserve manual entry through outages. |
| Quick Add | Title reference and optional episode hint | Open the [owner preview](quick-add.md). Only explicit confirmation can save, restore or enable a category. |
| Open externally | One validated detail URI | Launch only on a user gesture. Offer the catalog or title as a fallback. No playback, completion or watchlist write. |
| Watchlist | Add one reviewed title to a named destination | Require independent add-only support, destination consent and verifiable acknowledgement. Keep remote writes simulated. |
| Listening | One scoped aggregate snapshot | Require one listener, one instance and a known window. Replace the previous snapshot. Keep the transport simulated. |
| History and progress | Separate capabilities | No background synchronization. Keep reviewed [history imports](integrations.md) independent. |
| Disconnect | Remove the connection and cached provider data | Cancel pending refreshes. Discard late replies from previous connections. Preserve titles the owner saved. |

Treat the preferred application as a UI choice. It never grants a permission. A future transport should bind the installation, owner, provider, provider account and granted capabilities on the server. Never place secrets in preview URLs or browser persistence. Do not fetch a submitted URL. Resolve a validated identifier against a fixed configured origin. Honor throttling and timeouts. For an uncertain write, reconcile the destination before any retry.

## Harbor

**Harbor Community.** The [v1.0.3-beta deep-link code](https://github.com/HarborCommunity/Harbor/blob/431c447977f8bc422d49ede47ad9b2681edb1649/src/lib/deep-link.ts) shares and receives `harbor://detail/{type}/{id}`. This supports direct launching and pasting supported detail links into Quick Add without changing Harbor. Its [watchlist implementation](https://github.com/HarborCommunity/Harbor/blob/431c447977f8bc422d49ede47ad9b2681edb1649/src/lib/watchlist.ts) has separate storage for profiles and Nuvio. Use the [matching community patch](../companion/harbor/community.patch) for consent-based local adds. Keep the original patch separate.

**Original Harbor.** The read-only Harbor source checkout at `1f722a1` parses detail links in `src/lib/deep-link.ts` and passes the title and optional episode hint to `openMeta` in `src/App.tsx`. The OS selects the handler for the Stremio scheme. A successful navigation request cannot prove Harbor handled it. The [upstream feature list](https://raw.githubusercontent.com/harborstremio/harbor/main/README.md) describes independent history and watchlist features. Harbor publishes an [MIT code license](https://raw.githubusercontent.com/harborstremio/harbor/main/LICENSE). No independent public remote add API, authentication contract or quota was verified.

**Incoming.** The [optional Harbor patch](../companion/harbor/README.md) can open the configured TasteLog origin with URL-encoded fields from [Quick Add](quick-add.md). Example for a fictional show

```text
/admin/library?quickAdd=tmdb&category=tv&externalId=990&title=Winter+Orchard&season=2&episode=4
```

Resolve the catalog identity first. Display existing status or private restore before offering a duplicate. Plan, mark watched, rate, log and review remain decisions inside the owner editor. An episode hint does not mean the episode was watched. A repeat play needs a distinct intentional log. A retry reuses its original request ID.

**Outgoing.** Use `stremio:///detail/{movie|series}/{encodedMetaId}` for Stremio and `harbor://detail/{movie|series}/{encodedMetaId}` for Harbor Community. The two-slash Stremio form remains available for legacy handlers. See [watch apps](watch-apps.md) for the optional browser action and client privacy boundaries. Encode the identifier as one path segment. Use a verified movie or series mapping. Test against the target handler and catalog add-ons before claiming compatibility.

- An IMDb `tt…` ID needs a known media kind. [TMDB Find](https://developer.themoviedb.org/reference/find-by-id) can return candidates for an external ID. A series, episode, movie and person are distinct results. Never strip the prefix and reinterpret the number.
- Harbor mappings include `tmdb:movie:N` and `tmdb:tv:N`. Treat anime season splits, series adaptations, specials and Kitsu or MAL crosswalks as review cases. Do not convert special season zero to season one. See the reviewed Harbor files `src/lib/trakt/ids.ts` and `src/lib/simkl/ids.ts`.
- The local `addToWatchlist` in `src/lib/watchlist.ts` updates a local map. Its separate toggle can **remove** an entry and fan out to Trakt, Simkl and Stremio. A local result does not acknowledge those destinations. Never invoke the toggle. An independent companion would need to verify account and existing membership, accept an idempotency key, add only when absent, read membership back and report each destination separately. A watchlist operation must never generate a diary event. Keep Trakt history review independent and inspect prior watches before confirming a matching entry.

## Octo

**Evidence.** Upstream exposes a Listening read under its [dashboard routes](https://raw.githubusercontent.com/winters27/octo/main/crates/octo/src/controllers/admin/mod.rs). Its [sign-in gate](https://raw.githubusercontent.com/winters27/octo/main/crates/octo/src/middleware/admin_sign_in_gate.rs) accepts a listener for that read. The [scope check](https://raw.githubusercontent.com/winters27/octo/main/crates/octo/src/controllers/admin/listening.rs) binds a non-admin listener to their own account. Dashboard and admin callers can see everyone. A user filter still permits a household people table in the [response builder](https://raw.githubusercontent.com/winters27/octo/main/crates/octo/src/services/listening/mod.rs).

**Keep the live connector disabled.** The installed edition and version, a credential restricted to read-only listening, stable external API support and provider quotas remain unverified. Never request dashboard credentials, use an administrator with a user filter or try a household query to discover the current account. Reject an integration before connecting if its scope cannot be guaranteed. Request no audio or artwork.

For a future verified listener-only transport, contract-test a synthetic `GET /api/admin/listening?range=30`. Check the expected listener, `people === null`, the returned range, `rollup.days`, recording status and server time zone. Reject a mismatched account, broader scope, unexpected range or invalid counts. Do not store the raw response. Retain only display fields for the current listener and period. A repeated read replaces the snapshot. A failed refresh must show the failure and age of any retained snapshot. Remove stale data on account change or revocation.

The [rollup definitions](https://raw.githubusercontent.com/winters27/octo/main/crates/octo/src/services/listening/rollups.rs) cover rolling 7, 30 and 90 days and optionally 365 days when retained. Unsupported ranges can fall back to 30 days. Show the actual window in the server’s time zone. Plays, hours, daily trends and ranked artists and songs are useful. Limited top-song rows cannot establish full album rankings, recent-play order, calendar-year totals or lifetime totals. A saved selection requires confirmation of recording and credits. Never expand a count into dated plays or add it to manual history.

Octo describes its code license, trademark terms and separate non-commercial Music Graph terms in its [license section](https://github.com/winters27/octo#license). Use a separately implemented adapter. No graph data, provider code, logos or audio should ship with the fixture.

### Local Octo report format

The [private preview](integrations.md#private-octo-listening-report) reads a single UTF-8 JSON summary, up to 256 KiB. Use the [example](../public/library/octo-example.json) as the schema for an independent exporter. This is a TasteLog format. Compatibility with a native Octo export has not been verified.

- Match `format` to `tastelog-octo-v1`, `scope` to `listener`, `people` to null and `recording` to true. Choose aliases of 1–64 ASCII letters, digits, underscores or hyphens for `instance` and `user`. Do not include a server URL, personal identifiers, credentials, raw plays, household members, audio or artwork. Unknown fields at any level are rejected.
- Supply `range` as 7, 30, 90 or 365 days. Set `through` to the last local date and `timeZone` to a recognized server time zone. `rollup.days` is the number of consecutive days covered. It can be shorter than the requested range. Supply one row in `perDay` for each covered date in order, including zeros, with hours rounded to at least two decimals if needed. The sum must match `rollup.hours` within rounding.
- Include nonnegative play counts, hours and minutes. Supply at most 50 tracks and 50 artists. Use a unique opaque `songId` within the file for each track, a title and one artist credit. The album is optional. Combine multiple rows for the same artist name. Top songs’ combined play count must fit the total.
- The owner enters the expected aliases and period separately. Matching these values catches accidental file mix-ups. It does not verify upstream access. The parser removes aliases, IDs and per-item minutes before display. Only a separately confirmed manual save sends track details to TasteLog. Keep account access off until the live provider checks above are complete.

## Catalog and hosting decisions

Use [TasteLog’s existing setup notes](integrations.md) for credentials. The new preview link itself needs no provider credential. Recheck each service before any hosted offering.

| Provider | Deployment check |
| --- | --- |
| TMDB | Keep the approved logo and required notice in Credits. Review commercial licensing separately. Respect HTTP 429 even below a previously observed threshold. [FAQ](https://developer.themoviedb.org/docs/faq) and [limits](https://developer.themoviedb.org/docs/rate-limiting). |
| IMDb | Validate title references only. Access to [non-commercial datasets](https://data.imdb.com/non-commercial-datasets/) carries separate terms. Do not scrape title pages. |
| MyAnimeList | Keep the existing catalog-only client. Confirm current [application terms](https://myanimelist.net/apiconfig), attribution and quotas with the registered developer before extending use. |
| IGDB | Keep Twitch credentials server-side. The [API documentation](https://api-docs.igdb.com/#rate-limits) states four requests per second and describes commercial partnership separately. |
| Open Library | Respect [low-volume usage guidance](https://openlibrary.org/developers/api), one request per second by default or three for properly identified clients. |
| MusicBrainz | Preserve entity type as well as UUID. Check the [data license split](https://musicbrainz.org/doc/About/Data_License) before caching or republishing supplementary metadata. |

Before a live pilot, repeat tests for disconnection, refused access, throttling, ambiguous matches, retry after response loss, account change during refresh and a disabled category. Verify that visitor responses, exports intended for sharing and Steam summaries exclude every private connector field.
