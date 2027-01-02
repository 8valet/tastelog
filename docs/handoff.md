# TasteLog candidate review

See the [current release checks](release-readiness.md) for Phases 22–25 and the [installation guide](guided-install.md) for upgrades and recovery. The notes below describe an earlier candidate.

## Original review

**Recommendation** — Proceed with private evaluation of the single-owner application. Hold public beta invitations for an upgrade and recovery rehearsal, a review of previously shared metadata and demo assets, and physical-device accessibility checks. Keep live provider sync and public community accounts out of that beta.

All work is local on `codex/tastelog-roadmap`, starting at Phase 6 commit `dda9284`. Use `git rev-parse HEAD` for the checkout revision and [the roadmap](product-roadmap.md) for individual milestone commits. No version decision, branch merge, remote push, deployment or live migration took place. No Steam application, account or integration worktree was used for testing.

## Try the product

The local review folder contains **work/review/walkthrough.html** with 17 embedded images, the corresponding PNGs and **fictional-library.json**. These artifacts are outside Git. The phone captures use 390 px and desktop captures use 1280 px. The popup has its own dimensions. The file works offline.

For the disposable interactive preview use the roadmap checkout. The existing local dependencies and isolated server copy are ready. Check that ports 45761 and 45762 are free. Do not stop another service to reclaim them.

```powershell
$env:NEXT_TELEMETRY_DISABLED = '1'
$env:LIBRARY_TEST_WEBPACK = '0'
node work/server.mjs
```

1. Open [the local workspace](http://localhost:45761/admin/library) in a separate test profile. The disposable fixture accepts `owner@library.test` and `library-test-password`. Use fictional data only. Never expose this server to a network.
2. Start with a private manual save or use **Settings → Data → Review a library backup**. Only in this empty disposable instance, select **work/review/fictional-library.json**, leave sharing off and confirm replacement. Restoring replaces the whole library. The fixture contains six fictional films, three reviews or watches, a ranked list, favorites and a goal.
3. Open the diary, choose 2026 under Memories, then try the calendar and undated group. Explore **Pick for me → Match my mood and time → Relaxing → 30 minutes**. Winter Sun has a 24-minute estimate.
4. Try **Settings → Display on this device** and compare the cover grid with list views. **Optional integrations** contains the listening sample. Open Music and refresh the private report. The community lab resets on exit. Keep external app links closed during an isolated trial.
5. Stop your preview with Ctrl+C. The in-memory database is discarded. Browser preferences persist in that profile.

In a new clone, use the locked dependencies with `npm ci` and run `node scripts/library-test-server.mjs` on free ports 3211 and 3212. Use localhost port 3211 for the same empty preview. The local copy changes only port assignments. See [Setup](setup.md) for a separate self-hosted installation and [Deployment](deployment.md) for server configuration.

## Verification

The browser runs used headless Chromium, a disposable PGlite database with all eleven migrations, synthetic authentication and isolated Next output. The checked-in suite was mirrored with adjusted imports and isolated ports. Counts below overlap across configurations.

| Check | Result |
| --- | --- |
| Clean install and dependency audit | 395 packages installed, zero reported vulnerabilities. ESLint 9.39.5 deprecation and an unreviewed unrs-resolver postinstall warning remain. No new script grants |
| TypeScript, lint, generated library CSS and production build | Passed |
| Release scan | Passed across 189 tracked files. Separate artwork and licensing review remains necessary |
| Unit, database and contract suite | 82 passed, zero skipped |
| Browser suite | 63 passed, zero failures. Includes fresh installations, offline catalogs, visitor scope, navigation, undo, backups, category controls and the nine roadmap scenarios |
| Steam fixture rerun | 4 passed including two fresh-install tests, a supplemental session versus wishlist race and the original wishlist test |
| Books and Music fixtures | 11 passed with both synthetic transports enabled |
| Final preview run | 9 roadmap flows plus a disposable demo import passed. Anonymous snapshot stayed empty |
| Visual review | Checked screenshots in pairs and the independent popup. Verified 17 images load offline with navigation at five widths |

The responsive checks measured overflow at 320, 360, 390, 430, 768, 1024, 1280, 1440 and 1920 px. The tests exercise keyboard, focus, reduced motion, browser history and error paths. A headless check cannot certify screen-reader behavior, physical touch ergonomics, all long-text cases, native share registration or a real person's first-save time. The under-one-minute goal needs a timed usability study.

For reproduction use `npm test`, `npm run typecheck`, `npm run lint`, `npm run build:library-css`, `npm run build`, `npm audit`, `npm run check:release` and `npm run test:library:e2e` in a clean checkout with test ports free. The supplemental race and demo import used local test copies outside the tracked suite.

## Privacy, performance and recovery

- Cross-ID matching previously made private source aliases searchable through a public target. New merges keep those names off the target. Tested public projection, indexed search, detail, list-only exposure, captions and revocation. The change cannot identify historically unintended aliases. Review existing published title names, alternate names, descriptions and cover URLs before inviting visitors. A third-party image host may observe browser requests.
- Sharing a list publishes member metadata and captions even for private collection records. Public profile picks require public records and separate approval. Goals, tags, browsing choices, private reading quantities, listening snapshots and session durations stay outside visitor responses. Recheck publication after restoring. Downloads and previously seen content cannot be recalled.
- The capacity script used 5,000 works, 20,000 diary entries and 1,000 lists. One local run measured 300 ms for edit plus public projection, 14 ms for recap and 13 ms for matching. The 10,904,728-byte JSON export produced a 310,198-byte compressed restore request. It recovered privately in memory. This is a synthetic, compressible model test. It excludes hosting, network, rendering, database latency and concurrent load. Reproduce with `node --import=./scripts/typescript-test-register.mjs scripts/roadmap-capacity.mjs`.
- Duplicate review is capped at 100 suggestions. Whole-document writes, long reviews and request size remain the primary scaling risks. No migration was added. Preserve paired application and database backups and a pre-upgrade export. Follow [storage and rollback](architecture.md#storage-and-rollback). A real hosted rollback was outside scope.

## Integration decisions

**Steam.** No Steam-specific files, authentication, APIs, companion settings or tests changed between Phase 6 and this candidate. The independent companion branch was observed at `893cca1`. In a synthetic run a private 30-minute game session on playthrough three preserved 143 lifetime hours, notes, rating and the games-only summary. A stale wishlist apply returned 409. Re-preview and apply created a private wishlist record. Existing tests cover owner scope, AppID matching, retry safety, inserts and removed games. Recheck after reconciling branches. Relative to the shared ancestor `7e2b16a`, review README, the library model and package scripts for direct overlap. The broader historical comparison from `651dfd9` also touches the main library component and generated and source CSS. Resolve the CSS source first and regenerate it.

**Harbor.** Owner Quick Add accepts typed references. The outgoing link requires both a grant and preferred application. The OS chooses a Stremio handler. A simulated add performs no remote change. An actual add requires an authenticated, destination-specific, idempotent operation with acknowledgement. Avoid toggles and automatic Trakt, Simkl or Stremio fan-out. No downstream patch was applied.

**Octo.** Only a mock adapter is exposed. Verify the exact installed edition, read-only listener scope, account isolation, retention, revocation and limits before a pilot. Do not use household or admin access. No recent-play, album, calendar-year or lifetime ranking is inferred from partial rolling data. See [provider research and licensing](provider-review.md).

**Companion and social.** The [independent companion](companion-review.md) and mobile redirect are prototypes. Native loading and share-sheet registration remain unverified. Typed IMDb hints require a category. Unknown game slugs need manual review. The [community lab](community-review.md) is owner-only and temporary. Real accounts, feeds, messaging, moderation and public signup require a separate architecture decision.

## Open-source priorities

1. Rehearse an empty install, upgrade and rollback on a disposable target host. Verify email recovery, HTTPS, access policies, rate limits, backup sizes and anonymous reads. Inspect the tracked binary demo media for rights and privacy. The pattern scan skips images and cannot establish provenance.
2. Run keyboard, assistive technology and touch trials with consenting testers. Test the native companion on a separate browser profile and mobile sharing on supported devices. Keep manual entry available.
3. Retain the license, contributor guidance, security reporting, locked dependencies, CI and setup documentation. Schedule an ESLint upgrade and review the install-script warning. Split the large library component by workflow as the next maintenance task. Measure actual hosting performance before expanding history.
4. Evaluate the provider and community gates separately. Maintain the open-source single-owner core without billing or signup requirements. See the [baseline audit](quality-review.md) and [implementation log](roadmap-progress.md).
