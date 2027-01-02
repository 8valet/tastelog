# TasteLog review guide

Open the [offline walkthrough](local-beta.html) next to the owner workspace. The walkthrough provides sample files, seven tasks and a local review download. It records no personal information or library data. A local simulation cannot validate a real deployment. Use the owner workspace with sample records. Keep real accounts and credentials out of the review. A fresh install still starts empty and the optional categories stay optional.

## Try the homepage and a title

1. Open the overview on a phone and on desktop. Bookshelf remains the default. Check your profile, defining favorites and reading progress. Switch to Journal or Spotlight in Settings to compare. Monochrome remains the default for each.
2. Open a defining favorite. Reload the page and use browser Back and Forward. A title has a direct URL with `view=title&work=<encoded work ID>`. In Collection, tap the cover to open the page. As the owner, press and hold, right-click or use the actions button to edit.
3. Use **Quick edit** to change a rating, status or private like. Escape cancels and returns focus. A shared record can show a changed status and rating publicly. Quick edit leaves diary history alone. **More options** opens the full editor.
4. Log an episode from a title or Spotlight. Check the private diary and Undo. Episode coverage comes from logged ranges for the current season and shows up to twelve recent episode numbers. Gaps mean there is no logged entry.
5. Set a date under **Quick edit → Private release date**. Open **My insights** on the homepage. Filter by category and check the upcoming release. Clearing the date removes it. A downloaded calendar file includes the title and requests a one-day reminder. Import it once into a calendar you trust. Changes and cancellations do not sync.
6. In **Preview as visitor**, verify that unshared titles, private likes, progress, dates, private notes and owner controls are absent. Revoke a shared title and reopen the visitor link. Public diary entries and lists have independent sharing choices.

## Portable imports

Use **Settings → Data and backups → Import titles from CSV or MyAnimeList XML**. The preview runs locally. Review 25 rows per page. The [migration center](migration.md) can now save selections across pages. Recheck the category, rating, status, dates and review text. Existing and removed titles and matching aliases in the same category are blocked. A repeated title in one file is initially blocked. Save the title first. Then check **Match additional dates** to add distinct private diary dates. The existing rating, notes and visibility are preserved. Imported titles are local, private and have no remote cover or provider ID. A complete JSON backup remains the way to move a TasteLog library intact.

Use UTF-8 CSV with distinct headers and up to 5,000 records and 2 MB per file. This example creates two fictional films.

```csv
Name,Year,Watched Date,Rating,Review
The Last Platform,2021,2025-03-25,4.5,"Great sound, quiet ending"
A Small Observatory,2022,,,
```

- A Title or Name is required. A five-star score uses half-point steps. Blank or zero is unrated. Use ISO dates. A dated film or book creates a private diary entry. Undated review text becomes a private note.
- Letterboxd URI or Watched Date identifies a movie file. Exclusive Shelf identifies Goodreads books. The reader understands Author, Original Publication Year, Date Read, My Rating and My Review. Books use print editions. Music needs Artist or Creator and uses albums.
- Without a shelf or status, a dated item defaults to completed and an undated item to backlog. Progress is an episode count for TV and anime or a chapter number for comics. Unknown columns are ignored. Split large libraries and confirm the first batch before continuing.
- Opt-in repeat matching needs exactly one matching active record with the same category, title and year. Books also need a matching author. An alias collision, two editions, a missing year, a removed record or a date already in the diary including removed entries prevents a match. Resolve those cases manually.
- For MyAnimeList, use plain UTF-8 XML under 2 MB and up to 5,000 anime or manga entries. Check the title, status, progress and converted five-star rating. Account details, comments, artwork, links and personal history are ignored. Declarations of document types and external entities are refused.
- Imports do not connect an account, synchronize history or fetch remote artwork.

## Local calendar and simulated services

Choose **My insights → Upcoming releases → Review regional dates**. Use a JSON array with at most 2,000 entries and 500 KB. The example uses a fictional film. The offline walkthrough also supplies dates relative to the review day.

```json
[{"region":"SA","type":"movies","title":"Winter Orchard","year":2027,"date":"2027-10-10","confirmed":true}]
```

Choose the region explicitly. The preview filters by category, title and year, omitting past, unconfirmed, conflicting, ambiguous and already scheduled matches. The file is untrusted input and the confirmation flag is a claim by its supplier. Check it before saving a date. Only the approved date is saved. Reopen or refresh the private homepage to check reminders for today and tomorrow in the device’s local time zone. The opt-in applies to this browser. Hidden categories and visitors receive no notices. There is no background push, live polling or automatic sync.

Under **Optional integrations**, use sample mode for Octo. Change the response to exercise rate limits or listener changes. Failed verification clears the displayed report and stops scheduled refreshes. For Harbor, enable the detail preference on a supported category, then use the watchlist preview in the full editor. Simulate denial or a lost reply. Check the simulated destination before trying to add again. Avoid the external launch link during local rehearsals.

## Offline recovery

Run `node --import=./scripts/typescript-test-register.mjs --test tests/upgrade-rehearsal.test.mjs` after installing dependencies. The exercise creates an in-memory PGlite instance at the November preview-order baseline. It checks private and public views, takes a physical snapshot, applies subsequent migrations twice to verify idempotence, rejects a stale update, exports the newer state, rolls back to the original migration ledger, upgrades again and recovers the validated backup. No database URL is needed. Retain a separate pre-upgrade snapshot for a real deployment. The newer export belongs on the upgraded schema.

## Before a private beta

| Check | Evidence still needed |
| --- | --- |
| Data safety | On disposable hosted infrastructure, back up an old synthetic library, upgrade, compare private and public responses, restore, roll back and compare again. Include removed items and optional release dates. Older strict schemas may reject new fields. |
| Integrations | Follow the [provider checklist](provider-review.md). Verify Harbor add-only behavior, Octo listener scope and disconnect with approved test accounts. Check browser installation and mobile sharing on physical devices. Keep unsupported capabilities off. |
| Access | Run keyboard and screen reader walkthroughs on the supported browsers. Check zoom, contrast, large text, slow connections and a disabled catalog. |
| Operations | Review hosting costs, licenses, metadata attribution, support and removal procedures. Keep community mode private and simulated. |
| Launch | Obtain explicit authorization before contacting testers, publishing, tagging, merging or deploying. Stop a trial on any unexpected public data, overwritten record or irrecoverable import. |

### Feedback prompts for consenting testers

- Which title did you try to save first, and where did you expect to tap?
- Could you distinguish editing a current rating from logging a new diary entry?
- Could you find your next episode, reverse a mistake and check what a visitor sees?
- Which controls would you remove from the phone screen?
- Record device, browser, task, elapsed time and first point of confusion. Use fictional titles and redact screenshots. Do not request account credentials, personal exports or listening history.
