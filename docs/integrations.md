# Catalogs and Trakt

All integrations are optional. Use your own developer accounts and review each provider's current terms, attribution, and permitted use before deploying. A configured credential is not proof of a successful request. Missing settings leave manual entry available.

## Books

Manual entry works with no catalog. In Add title, choose Books, then choose Print, Ebook or Audiobook. Enter authors in display order, one per line. ISBN, publisher, edition and length are optional. For a second copy of the same title, choose **Add as a separate edition** to keep independent progress and history.

### Open Library

For low-volume, user-initiated metadata lookup, set the server variable `OPEN_LIBRARY_CONTACT` to an email address you are willing to send to Open Library and restart the application. Leave it empty to disable lookup. No API key is needed. Use **Look up an edition on Open Library** in the manual form or under **Edit title metadata**. Compare the edition and confirm the link, then save. Linking only fills blank fields. Review them before saving. Removing a link keeps the stored bibliographic fields.

The server sends your query and an identifying User-Agent. It keeps the last search in memory for up to a minute for reuse, limits requests to one per second per process and backs off for a minute after HTTP 429. A timeout or missing edition leaves the manual form usable. There is no background sync or artwork download. The saved record retains the approved bibliographic fields and separate work and edition identifiers. Shared book details link to Open Library. Review the rights to any cover you supply separately.

This adapter is intended for small self-hosted installations. A scaled service would need coordinated rate limiting and a separate provider review. See [Open Library usage guidelines](https://openlibrary.org/developers/api), [edition search](https://openlibrary.org/dev/docs/api/search) and [licensing notes](https://openlibrary.org/developers/licensing).

### Google Books

Google Books remains a candidate only. Public-data requests require application identification. A separate review would need to cover project quotas, branding, attribution and retention of fields and images in backups. Charging users requires a separate agreement or written permission under the published Books API terms. TasteLog does not request a Google key or fall back to Google automatically. See [API access](https://developers.google.com/books/docs/v1/using), [branding](https://developers.google.com/books/branding) and [Books API terms](https://developers.google.com/books/terms).

## Movies and TV: TMDB

Register an application in [TMDB API settings](https://www.themoviedb.org/settings/api). Set `TMDB_READ_TOKEN` to the API Read Access Token (bearer token). The separate API key field is not the setting this adapter uses. Search/details provide metadata and posters, not playback. Retain the Credits attribution in Admin and follow any branding requirements for your intended use.

[TMDB authentication documentation](https://developer.themoviedb.org/docs/authentication-application)

## Anime: MyAnimeList

Register an application in [MyAnimeList API configuration](https://myanimelist.net/apiconfig) and set `MAL_CLIENT_ID`. The adapter uses official v2 catalog search/details with `X-MAL-CLIENT-ID`. It does not connect a MAL user account or sync a user's list. AniList is not integrated.

## Games: IGDB / Twitch

Register your own confidential application in the [Twitch developer console](https://dev.twitch.tv/console/apps). Set `TWITCH_CLIENT_ID` and `TWITCH_CLIENT_SECRET`. The server obtains an application token and uses IGDB search/details. Game artwork uses portrait covers; missing artwork has a built-in fallback.

[IGDB setup documentation](https://api-docs.igdb.com/#account-creation)

## Trakt history review

Trakt requires your own deployed HTTPS app. Register the exact callback `https://YOUR_DOMAIN/api/library/trakt/callback` in your Trakt application, then set `TRAKT_CLIENT_ID` and `TRAKT_REDIRECT_URI`.

Generate a new local encryption key:

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Save the result as `TRAKT_ENCRYPTION_KEY` on your server. Keep it stable and backed up securely; changing it makes previously stored Trakt tokens unreadable. Never put it in a public variable or commit it. This is a local encryption key, not an API credential to paste into chat.

Deploy/rebuild, sign in at the exact HTTPS origin configured in the callback, and open Admin → Trakt → Connect Trakt. The app uses S256 PKCE and encrypted server storage. It intentionally refuses localhost HTTP OAuth connections.

Use **Check for watches**, review the titles, then select what to import. Imports are private and do not write back to Trakt. Existing manual ratings and states are preserved. TV tracking is at title level; there is no episode mapping. Automatic background sync is not enabled.

Use your own provider accounts to verify real searches and OAuth after setup. The automated browser suite mocks external transports and does not establish live provider approval, token renewal, revocation, or email delivery.

## Music

In **Add title**, choose Music. Select Album, Artist or Track. Add credits and album tracks one per line. Opening a release never saves its tracks automatically. **Save track** lets you check the credits and favorite that track independently. Use **Filters → Music type** to separate albums, artists and tracks. **Listening by month** counts each logged listen using its calendar date. Marking a title Listened adds no history. Undated listens remain in Diary.

### MusicBrainz

For small non-commercial self-hosted installations only, set `MUSICBRAINZ_CONTACT` to a server contact email you are willing to send with each search. Restart the app. Leave the variable blank to disable searches. Removing it and restarting disables future requests. **Edit title metadata** also lets you remove a saved link. There is no account authorization.

An explicit lookup sends a query, entity type and identifying User-Agent to MusicBrainz. Results include at most eight candidates. Verify the artist credits and the specific issue or release group before confirming. Only blank fields are filled. Saving preserves the approved metadata and link. Public entries and JSON backups can include those fields. No artwork, tags, recordings or listening history are retrieved. User-provided cover URLs need separate rights review.

The adapter uses core metadata only. It limits searches per server process to one every 1.1 seconds, backs off on 429 or 503, and times out after eight seconds. Deployments with multiple processes sharing an IP need coordinated pacing. Review the [API policy](https://musicbrainz.org/doc/MusicBrainz_API), [rate limits](https://musicbrainz.org/doc/MusicBrainz_API/Rate_Limiting) and [data licenses](https://musicbrainz.org/doc/About/Data_License) before scaling or commercializing.

### Local listening history

In **Settings → Import listening history**, select a UTF-8 JSON file in this format. The example is fictional.

```json
{
  "source": "my-player",
  "complete": true,
  "plays": [
    {
      "id": "play-42",
      "date": "2025-12-31",
      "kind": "track",
      "title": "Dusk",
      "artist": "Mira North",
      "playedAt": "2026-01-01T01:00:00Z"
    }
  ]
}
```

- Use a stable source label and play ID, never a credential. Each deliberate listen needs its own ID. Preserve IDs between files. The optional timestamp stays private. The required date is the day you listened locally. Use `album` or `track`.
- Files must be complete and contain 1–200 plays within 500 KB. Select a window of up to 31 days and confirm up to 25 plays at once. TasteLog preselects up to 25 unambiguous matches per batch. Review and confirm each new batch separately. Only confirmed matches are sent to your TasteLog server.
- A title, item type and credited artist must match a saved item, including punctuation and accents. Choose between ambiguous editions or skip them. Missing and removed items are skipped. Previously imported IDs remain reserved even after diary removal. Failed and partial batches write nothing. Review a fresh file or refresh after a conflict.
- Imports do not change existing ratings, statuses or visibility. The library caps diary entries at 20,000. Import stops before the uncompressed document reaches 6 MB, reserving 4 KB for restore overhead. Larger histories need separately paged storage with their own backup and deletion controls. Bulk sync stays disabled.

### Private Octo listening report

To see your most played tracks and artists without creating diary entries, enable Music, then open **Settings → Integrations → Optional integrations**. Select **Preview local Octo reports**, follow **Open Music** and expand **Octo · private report**. Sample mode and local reports are separate choices. Both start off on a new device.

Try the [fictional summary](../public/library/octo-example.json) using instance alias `studio`, listener alias `river` and **7 days**. Choose the file after entering these values. The aliases let you catch a mix-up between files. They cannot authenticate the source. Only open a summary you trust.

TasteLog reads this JSON in the current browser tab. It saves only the choice of mode on this device. Changing the alias or period, choosing another file, closing the panel, leaving Music or turning off the feature clears the report. **Review track** opens Quick Add for a new track. Confirming the default action saves its title and credits, including the album if supplied, to your private backlog. It never converts play counts into diary entries. Choose **View saved track** to open an existing match by title and artist.

The file uses a [TasteLog interchange format](provider-review.md#local-octo-report-format). A trusted exporter must prepare it from one listener’s data. No live Octo account connection or dashboard upload is needed.

### Account providers

Last.fm and Spotify access remain disabled. Neither supplies covers, metadata or account history to this build. Last.fm recent tracks use a key and paginated results. An account integration would need reliable play identities, handling for incomplete and now-playing rows, and confirmation of applicable retention, attribution, quota and commercial terms. See [Last.fm API](https://www.last.fm/api) and [recent tracks](https://www.last.fm/api/show/user.getRecentTracks).

Spotify recent plays require user authorization. Account revocation, quota eligibility, analytics restrictions, retention, artwork and attribution rules require independent review before use in a permanent, mixed-media library. See [recent plays](https://developer.spotify.com/documentation/web-api/reference/get-recently-played), [quota modes](https://developer.spotify.com/documentation/web-api/concepts/quota-modes) and [developer policy](https://developer.spotify.com/policy).
