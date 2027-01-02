# TasteLog launch kit

Draft for review. No publication date or version has been chosen. Nothing here authorizes a release, deployment or outreach.

## Draft release notes

TasteLog brings seven kinds of media together in a personal library. Start with an empty Bookshelf, switch to Journal or Spotlight, or bring over titles you already track. The default appearance is monochrome. Add accents if you want them.

- **Start with a file.** Preview supported CSV and MyAnimeList XML files, review duplicates, map columns and undo the last private import before your next edit. The edition review keeps validated ISBNs, publisher and page totals. Matching suggestions account for creators and supplied ISBNs.
- **Return to your place.** Quick Add, reading updates, episode progress, game sessions and listens feed a single diary. The daily shelf refreshes when the local date changes. Review milestones and download a card with category counts.
- **Control visibility.** Private entries stay out of the visitor library. Preview what visitors can see before sharing. Public lists can reveal titles and captions even when the collection record is private. Revoking a public item cannot recall copies others already saved.
- **Bring in a screen title.** Paste a [Harbor or Stremio](watch-apps.md) title link, or install the optional Quick Add shortcut to open a review in your browser. The [experimental Harbor companion](../companion/harbor/README.md) adds optional local handoffs and requires a separately patched Harbor build.
- **Try the [native Android app](../android/native/README.md).** Explore fictional titles offline or connect to a trusted HTTPS installation. Browse covers, log progress, keep a diary and review pending edits. The [original client](../android/README.md) remains a separate option for the mobile web workspace.
- **Try first.** Open the standalone sample for 14 fictional titles or run the full local trial with 44. No live catalog account is required for either option.

This is a single-owner app. Persistent installations need Supabase. The browser sample covers a subset of the product and discards edits on reload. The full app needs a connection to save. Optional catalog integrations depend on the owner's configuration. No live service compatibility or physical phone testing is implied.

The changes since Phase 42 require no new SQL migration. For older installations, review the [migration sequence and rollback plan](release-readiness.md#upgrade-and-recovery) against the actual starting commit. Before upgrading, preserve the prior application, configuration, authentication state, database snapshot and private JSON export together. Test recovery on an isolated duplicate first.

## Prepare the tour locally

Run `npm run test:tour`, then `npm run stage:tour`. The staging command writes a new directory under ignored `work/`. Inspect its contents before distributing anything. The standalone demo consists of just [demo.html](demo.html). The full tour directory also includes the landing page, recording, screenshots, license, setup and project guides. Open `index.html` locally or use `npm run tour` to serve an isolated copy on loopback. To archive it, zip only the contents of that generated directory.

Keep the trial database, beta server, feedback reports, private configuration and source checkout out of the static package. Never expose the local trial sign-in or simulated authentication service as a public demo. The sample uses invented names, inline illustrations and no persistence. The recording is silent.

## Draft GitHub announcement

### A home for what you watch, read, play and listen to

I built TasteLog because I wanted to remember the games I paused, the books I loved and the albums I kept coming back to in one place. A single diary lets me see how those interests fit together.

You can use it privately, build shelves and share selected entries. There is a small interactive example in `docs/demo.html`. For the full experience, run `npm run try` from a clean checkout with Node.js 24 or later and npm. Use fictional data in the trial.

I'd love to hear where you got stuck getting started, what you expected to stay private and whether resuming an unfinished title felt natural. Please use fictional examples in feedback.

## Draft for self-hosting communities

I made TasteLog, an MIT-licensed, single-owner media tracker for movies, TV, anime, games, manga and comics, books and music. The app runs in Docker Compose with Supabase for authentication and storage. You can try a disposable local library without setting up a database or catalog account.

I'm looking for feedback on installation, backup recovery and moving an existing collection. The [project repository](https://github.com/8valet/tastelog) includes the source and setup guides. Please keep credentials, personal exports and private screenshots out of reports.

## Release decision

Use the [evidence and remaining checks](release-readiness.md). Verify the intended commit is available at every linked destination before using either draft. Check community posting rules and obtain approval for each external action. If a trial exposes private data, loses an edit or unexpectedly contacts a provider, stop and investigate before continuing.
