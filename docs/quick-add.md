# Quick Add and progress

Use **Add title** in the owner workspace. Search the library, add by hand, choose a catalog result or expand **Quick Add from a link**. Review the match, choose a status and select **Save entry**. A favorite needs no rating. The original rating stays in place when a new entry has no score. To associate a score with a particular experience, choose a log action. Change **Also update my current rating** only when that experience should also replace the current score.

## Everyday use

- **No date known** — Mark a title watched, read, played or listened to without creating a dated entry. Choose a log action to record an experience. Set a past date for a backfill. A dated book completion counts toward reading goals. Keep undated book completions in Collection.
- **TV shows and anime** — From Continue, tap the next episode to log a private watch. Use **Log episodes** for a single episode or a range in one season. Choose **Review a season** for a season review. Use **Add a review** and the spoiler control for both. An older range keeps your furthest position. Start a new season by entering its number and episode 1. Mark the series watched explicitly.
- **Games** — Choose **Log session** and enter the minutes and playthrough number. Increase that number for a replay. Use **Log finish** for a completion. Session times and run numbers stay private. A session leaves lifetime hours alone.
- **Books and comics** — Continue advances a print page, one percentage point in an ebook, one minute of audio or one comic chapter. Use **Update progress** for an exact position or chapter. A reread is a separate diary entry. Logging the end of a read is a separate decision from reaching the last page.
- **Music** — **Listened again** adds one private play to the active album or track. **Log a listen** opens the full editor. Playing a track never creates an album play.
- **Undo** — Use the confirmation bar immediately after saving. Undo restores the prior collection record or moves a new record to Recently removed. It soft-deletes the added diary entry. A subsequent write invalidates the action. Undo cannot retract information already seen by a visitor.

Collection and diary audiences are separate. On a shared title, a new private log leaves collection status and rating alone unless you choose to update them. Publication of an episode or season review includes its season and applicable episode range. Private details such as tags, edition notes, platform, session duration and playthrough number stay in owner data. An existing public list may already show a title. Hiding a category keeps existing sharing intact.

## Incoming previews

The same editor accepts a GET to the installation's **/admin/library** route. Only a signed-in owner sees the preview. Opening a link cannot write. Enabling a hidden category and privately restoring a removed record each require a separate owner action. The final save uses the existing authenticated same-origin write path and revision checks. There is no anonymous write endpoint or external account authorization.

Example using fictional metadata

```text
/admin/library?quickAdd=tmdb&category=tv&externalId=990&title=Winter+Orchard&year=2021&season=2&episode=4
```

| quickAdd | category | externalId | Additional fields |
| --- | --- | --- | --- |
| imdb | movies, tv or anime | tt followed by 7–10 digits | Supply the category and confirm the adaptation. No IMDb lookup. |
| tmdb | movies or tv | Numeric title ID | Optional season and episode for TV |
| mal | anime or comics | Numeric anime or manga ID | Optional season and episode for anime |
| igdb | games | Numeric IGDB game ID | A Steam AppID is a different identifier |
| openlibrary | books | Edition ID such as OL123M | Confirm the work ID, author and format for a new edition |
| musicbrainz | music | MusicBrainz UUID | Required entity of artist, release, release-group or recording |

All support optional **title**, **year** and **artwork**. Artwork accepts a simple local filename under `/library/` ending in .png, .jpg or .webp. Encode values using URLSearchParams. Only send title metadata intended to appear in browser history. Never include credentials, notes, ratings or reviews.

Alternatively set **quickAdd** to a URL-encoded HTTPS detail link from www.themoviedb.org, themoviedb.org, myanimelist.net, openlibrary.org or musicbrainz.org. Use a direct link without tracking parameters. The parser extracts identifiers locally. It rejects unknown hosts, duplicate fields, unsupported types and extra parameters. The optional catalog lookup goes through TasteLog's existing owner catalog API. The supplied URL is never fetched. Review unverified titles and IDs before saving. Text matching helps flag possible adaptations and alternate titles but cannot establish identity across providers.

## Compatibility

No migration is required beyond the existing Music migrations. New records and events may use optional fields and new event kinds. The current reader accepts earlier backups. Older strict readers may reject newer data. Keep an untouched pre-upgrade export for rollback and test a restore on a disposable installation before switching versions. Retain a current export if rolling back, as restoring a pre-upgrade snapshot excludes later changes.

See the [independent companion and share target](companion-review.md) and [provider contracts](provider-review.md). The browser prototype accepts only the listed direct catalog addresses. The empty Add title field accepts pasted Harbor Community and Stremio detail links. See [watch apps](watch-apps.md) for Stremio Web, Android sharing and add-on setup. See the [optional Harbor companion](../companion/harbor/README.md) for the two-way local handoff. A typed IMDb hint requires a category from the sender. Harbor launches require a local grant and an explicit click. Keep remote watchlist writes, live Octo access and progress sync disabled. Continue using the independent Steam companion for its own workflows.
