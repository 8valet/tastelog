# TasteLog release preparation

See the [Phases 59–63 rehearsal](candidate-59-63.md) for the Compose client, on-device timing, integration boundaries and latest local checks. Earlier results below refer to earlier revisions. The current scan also fails when non-ignored files are missing from the index.

**Scope.** One owner per installation, private records by default and optional visitor sharing. This candidate is available for source review. The hosted trial, human usability review and release decision are open. The [private trial](private-beta.md) uses an isolated database and simulated services.

## Local candidate after Phase 45

This change set builds on `53d2cd6`. No migrations or backup format changes are required. The [Android project](../android/README.md) is a client for an existing trusted HTTPS installation. The browser app remains independently installable. The [Harbor handoff](../companion/harbor/README.md) keeps an explicit IMDb movie in Movies when it carries an anime hint.

| Check | Local result |
| --- | --- |
| Application and dependencies | Clean npm install, build, TypeScript, lint and 120 unit and database tests passed. The production and complete dependency audits reported zero findings after three development dependency updates. npm still flags ESLint 9 support and an unresolved install-script preference. |
| Browser coverage | 98 Chromium scenarios, 69 checks across Chromium, Firefox and WebKit, six production web app checks, two isolated catalog checks and three offline tour tests passed. These suites overlap. The new regressions cover period filters, diary paging and revoking shared shelf entries. |
| Packaged application | Synthetic Compose tests passed login, owner edits, compressed restoration, readback and rejection of foreign and missing origins on an external port. Installation, backup, upgrade, rollback rehearsal, readiness, service outage and runtime identity passed. The CI workflow now includes the container exercise. |
| Android | Built the local APK and checked its signature. Five unit tests and Android lint passed. On a fresh Android 14 emulator, a separate instrumented debug build received a synthetic catalog share, waited for owner review and rejected a cleartext origin. The instrumented check uses no account. |
| Size and recovery | The synthetic capacity rehearsal produced a 10,904,728-byte JSON file and a 310,198-byte compressed restore request. No personal records were used. |

For rollback, keep the previous application image, site configuration and a verified database backup. Return to the previous application and proxy configuration together. A previous image with an internal bind address may need its previous proxy arrangement to keep sign-in working. Do not restore a database over newer edits as part of a routine client rollback. Removing the Android client leaves the server library in place.

**Before public distribution**, verify the exact reviewed revision in remote CI and CodeQL, perform the hosted sign-in and recovery exercise, and complete physical device and independent user review. Include real HTTPS sign-in, document imports and exports, app resume, screen reader navigation and private sharing checks. Keep production Android signing, provider credentials, repository publication and Steam reconciliation separate. The APK built here is signed for local evaluation only.

## Phases 43–45 · Local verification

The application changes are in `bad7a13`. The [interactive sample](demo.html) and staging command are in `da3b4a1`. The [launch kit](launch.md) contains drafts only. No SQL, Steam-specific code, deployment, version or remote changes were made in this round.

| Check | Local evidence |
| --- | --- |
| Daily use | Simulated December 29 through January 4 in Riyadh, one private event per category. The first run reproduced a server/client day mismatch and stale monthly count. The shared calendar now hydrates from the server day and follows local date changes, including resume. The regression also checks replay, a stale edit, sharing, revocation and private restore. |
| Import and metadata | New tests cover validated edition information, equivalent ISBN forms, conflicting authors, credits, music kinds and stale identifiers. Undo cannot remove another import through reuse of an old request identifier. |
| Automation | A clean install, production build, type check, lint, 113 unit and database tests, 94 Chromium scenarios, six production PWA scenarios and three standalone demo tests passed. Both npm audits reported zero findings. Existing ESLint support and install-script warnings remain. |
| Browser coverage | The initial engine matrix passed 56 of 57 checks. Firefox reused a request ID from a prior run of the new simulated week. The fixture now generates unique IDs and checks every new revision. Both import and week scenarios then passed twice on each engine, 12 checks in all. This targeted rerun overlaps the matrix. |
| Operations | Local Docker with synthetic PostgreSQL passed installation, upgrade, backup restore, re-upgrade, readiness, runtime identity and outage checks. Capacity covered 5,000 titles, 20,000 diary events and 1,000 lists. |
| Tour | The 13-file static allowlist excludes the application, database and environment. The browser demo passed all-category interaction, keyboard, reset, reload and zero HTTP request checks in Chromium, Firefox and WebKit. The static server returned 404 for the owner route and project configuration. |

**Open work.** Complete the [owner trial](private-beta.md), review consenting human feedback and run the hosted checks below. Coordinate independent Steam work before any integration. Verify remote CI and CodeQL on the final reviewed revision. Leave physical-phone checks and publication for the final round. A local browser test cannot stand in for a person, a hosted email or a real phone.

## Phases 37–42 · Local candidate

Application revision `6e8b9b27e48dfefea31a3a389c82d4dcc8a4a4bd` builds on Phase 36. The accompanying documentation and recordings are separate. No migration, integration-specific change or version selection is included. This is a local assessment of the candidate. It does not establish a hosted release date.

### What to try

- Start with an empty library and [import a collection](migration.md). Try the duplicate and reload checks in the [walkthrough](private-beta.md). An import stays private and can be undone until the next edit.
- Expand **Today in your library**. Check date anniversaries, daily favorites, unfinished titles and suggestions. In **My insights**, compare yearly totals and diary milestones with a known diary. The taste card contains counts from visible categories only. Saving it to your device does not publish anything.
- Run `npm run try` on a clean checkout or follow [the guided setup](guided-install.md) for a persistent instance. There is no self-contained production database in the demo.
- View the [product tour](index.html) from the source folder. The two tour stills use the 44-title disposable trial. The short silent video and remaining screenshots use the seven starter samples. All illustrations come from the app. No external image or account is needed.

### Local evidence

| Area | Result |
| --- | --- |
| Build and contracts | Clean npm install, production builds, lint, TypeScript and 110 automated tests passed. The npm audit reported zero findings. npm warned about ESLint 9 support and a pending install-script decision for unrs-resolver. Review the toolchain separately before choosing a release build. |
| UI and privacy | 93 Chromium scenarios passed during development. After the final layout and walkthrough changes, 54 Chromium, Firefox and WebKit checks, 23 targeted Chromium checks, six production PWA checks and two optional catalog fixture checks passed. Counts overlap. |
| Import | The model accepted 5,000 synthetic undated rows, exposed zero to visitors and returned to zero after undo. A separate 850-row automated case covers dated imports. A 36-row browser scenario checks custom columns, cross-page selection, private diary, card download and undo on reload. |
| Recovery | Docker Compose with disposable PostgreSQL passed fresh setup, guided configuration check, upgrade, restore, re-upgrade, readiness and simulated outage. A synthetic capacity run covered 5,000 titles, 20,000 events and 1,000 lists. The test export was 10,904,728 bytes and the compressed restore request was 310,198 bytes. |
| Accessibility | Automated checks on the populated daily shelf, taste card, migration settings and local introduction found no violations in the selected WCAG rules. Keyboard, browser emulation and automated checks cannot validate physical-device ergonomics or assistive technology. |
| Source | Run `npm run check:release` for tracked files and `npm run check:history` on a complete checkout for paths, messages and blobs reachable from HEAD. The only reviewed historical exception is the exact old setup test blob with synthetic example.test connection strings. The scan does not inspect other branches, deployment secrets or repository settings. Review the full publication scope manually. |

### Before publication

1. Run the owner trial using the [private beta checklist](private-beta.md). Keep automated exercises separate from human results. Resolve all stop signals. Have consenting testers try a fresh install, migration, recovery and revocation. The owner handles invitations.
2. Perform the hosted checks below on a disposable installation with synthetic accounts. Verify physical phones, actual keyboards, installation, screen readers, sharing and resume after interruption. Keep the phone installation step for the final device round.
3. Reconcile independent Steam work with its owner before combining branches. Recheck sharing, exports and recovery on the exact proposed revision. Verify the visitor status and ordering behavior against the open report. Confirm remote CI and CodeQL on that revision, review history and demo rights, and review dependency warnings.
4. Confirm the distribution scope, release notes and rollback target. Obtain a separate explicit decision before merging, tagging, publishing, deploying or updating a downstream project.

## Unreleased changes

Compared with the public baseline `651dfd9`, this candidate adds configurable categories including Books and Music, monochrome Bookshelf with optional layouts and accents, responsive shelves, Quick Add, progress, dedicated title pages, diary and imports, recommendations, recaps and setup tooling. See the [roadmap](product-roadmap.md) for the scope of each milestone.

- **Stability.** Onboarding keeps rapid changes responsive. Adding a title avoids flashing empty or stale results. First-save and cross-session checks use a separate cleanup session. The rating assertion identifies the selected work.
- **Accessibility and layout.** Desktop activity controls sit beside the chart. Empty states follow the page heading. An empty owner diary links to the title picker. Catalogs have one expandable status summary. The phone grid, monochrome defaults and existing publication choices remain intact.
- **Privacy.** An isolated regression checks each category before, during and after sharing, including direct title reads, indexed browsing, the visitor preview and private notes. An unconfigured catalog still supports manual entry. A remote image host can see requests for its images.
- **Review.** Updated [desktop](screenshots/overview.png), [phone](screenshots/phone.png), [title](screenshots/title.png), [picker](screenshots/roulette.png) and [first run](screenshots/welcome.png) examples use fictional private samples. Run `node scripts/record-demo.mjs` separately from browser tests to refresh the recordings and stills. The report command now counts unaided, assisted, blocked, stopped and incomplete core trials separately.

## Upgrade and recovery

The baseline has eight SQL migrations. This candidate has eleven. Use the [guided installer](guided-install.md) to review the additional files in order.

1. `202612240001_library_preferences.sql`
2. `202612240002_creator_search.sql`
3. `202612240003_music.sql`

Pause writes and retain the original app, configuration, Auth state, migration history, database snapshot and a private application export together. Review any existing manual installation before adopting migration tracking. Check the expected owner and pending files before applying anything. Confirm a second migration preview is empty. Verify old sharing choices, aliases and captions, one private edit, one deliberate publication and revocation, then backup restore on an isolated duplicate.

If verification fails, stop writes, preserve any later edits separately and [restore the matched pre-upgrade installation](guided-install.md#verify-or-recover). An older app may reject the newer document. No production migration is implied by a successful local rehearsal. Phases 30–34 change no migrations or integration-specific code.

## Phase 34 baseline

The Phase 34 application and demo revision is `94be7986042b14052b930aacf8caff6c27b9a898`. Revision `dcb2bf7` only renames a Playwright fixture callback to distinguish it from a React hook. The subsequent readiness edits are documentation. No version or distribution tag has been selected.

- Node 24.18.0 clean install, production build, type checking and 102 unit and database tests passed locally. The full and production-only npm audits reported zero findings. Lint passed after the fixture callback rename.
- All 78 Chromium tests passed without retries. Four extra checks passed with local provider fixtures, covering book matching, music identifiers, a phone catalog outage and a simulated game import. The production trial also passed first-run and Quick Add checks at all three widths, including focus return after Escape.
- Docker Compose with local PostgreSQL passed fresh installation, upgrade, backup restore, re-upgrade, readiness, runtime identity and outage checks. The separate capacity rehearsal covered 5,000 titles and 20,000 diary entries. Neither test used a hosted account.

## Collection and compatibility checks

Both reset controls keep the current category and list. A search with no matches can expand to all statuses. The collection shows the sort name and filter result count. Closing Quick Add returns focus to the button that opened it. Mixed grids give every cover the same height, with a record behind a square album sleeve. Games keep their 3:4 covers on their own shelf. Generated cover titles sit below the menu on the owner’s collection grid.

The release layout test covers 20 owner views at 320, 390 and 1280 CSS pixels with reduced motion. These include seven collections and all seven settings destinations. It checks horizontal overflow and runs axe at each width. Automated checks cannot evaluate every device, focus path or screen reader.

### Local verification record

The application revision is `f36ee461b7f06713e4b3757844e6a63a9f31c783`. The [optional populated trial](private-beta.md#explore-a-populated-library) and its tests are at `00ef6c25dff9bf0e4515b59e939ebbe24e17cf1d`. These changes require no database migration. Stop the disposable launcher to discard its data.

- All 79 Chromium tests passed without retries on the application revision. Another local process used port 3211, so the verification copy used 47411 and 47412 for the browser and fixture server. Application files matched the source checkout. The four additional simulated catalog and outage checks passed.
- The launcher revision passed 104 model, configuration and database tests, lint, type checking and the optimized build. All 12 selected browser tests passed across Chromium, Firefox and WebKit. Both dependency audits reported zero findings.
- Both optimized trial modes passed sign-in, reload, sign-out and return to the sign-in page in all three engines. The default trial had zero titles. The populated trial had 44 private titles across seven categories and zero visitor titles. The collection, search and filter sheet had no horizontal overflow or axe findings in 30 sampled browser and viewport combinations.
- The launcher revision passed the Compose and PostgreSQL rehearsal for fresh setup, upgrade, restore, re-upgrade, runtime identity, readiness and a simulated outage. The capacity rehearsal passed with 5,000 fictional titles and 20,000 diary entries. No hosted project or live catalog was used.

## Reproduce the checks

Use a clean checkout, Node 24 and a local Docker engine running Linux containers. Run commands in sequence. The browser tests and demo recorder use the same loopback ports. Keep live credentials out of the checkout.

```sh
npm ci
npm run lint
npm test
npm run build
npm run typecheck
npx playwright install chromium
npm run test:library:e2e
npx playwright install firefox webkit
npm run test:library:engines
npm run bench:library-index
npm run test:compose
npm audit
npm audit --omit=dev
node --import=./scripts/typescript-test-register.mjs scripts/roadmap-capacity.mjs
npm run check:release
```

The full browser suite uses ports 3211 and 3212. The cross-browser suite uses 47311 and 47312 and exercises Chromium, Firefox and WebKit against a disposable library. Both suites and the optimized private trial share a build directory. Run them sequentially or in separate clean checkouts. Only the private trial launcher sets the flag for its local HTTP cookies. Real installations need HTTPS.

The tests exercise onboarding, single-owner sign-in, add and edit, optional samples, public projections, revocation, backup restore, catalog outages and responsive layouts. The [CI workflow](../.github/workflows/ci.yml) shows how to run the simulated catalog fixtures. To include the separate phone outage check, run the game fixture command with `fresh-install.spec.mjs -g "through a catalog outage"` in place of `steam.spec.mjs`. Keep external sync disabled.

The Compose test requires port 46279 and may pull the Node 24 and PostgreSQL 17 images. It creates a unique project with disposable database storage and an isolated HTTP fixture. It tests a fresh CLI installation, a baseline upgrade, a logical dump, restore into another database and re-upgrade. It checks the production container's runtime user, owner sign-in page, readiness response and HTTP 503 during a simulated outage. It removes its project afterward. The two fixtures exercise separate paths. Real Supabase Auth, PostgREST and email delivery require a hosted rehearsal.

The local index benchmark used 1,232 fictional titles and 164 diary entries. The public preview was 65% smaller than the full public document and the owner preview was 68% smaller. A 24-item page measured 26,450 bytes for each scope. These are fixture sizes. Measure actual network and database latency separately. A 5,000-title regression checks that the dialog avoids repeated normalization as the query changes.

## Remaining checks

The [owner trial](private-beta.md) starts locally. Keep the following steps open until someone records actual results.

- Before any release, reconcile separate Steam work with its owner and confirm that both visitor status filters and preserved preview order match [issue #2](https://github.com/8valet/tastelog/issues/2). Check the final diff and GitHub CI and CodeQL runs for that exact commit. Keep the portfolio on its own [review process](portfolio-updates.md).
- Review the deprecated ESLint 9 toolchain and pending `unrs-resolver` install script warning before upgrading dependencies. The script delegates to a native binding installer. The local clean install and lint succeeded without granting new script approvals.
- Review the entire distributable tree, repository history, asset provenance and provider notices. The release scan is limited to tracked working files and selected patterns. It cannot certify prior commits, media or deployments.
- Rehearse with a disposable hosted project. Verify recovery emails, correct owner allowlisting, private saves, deliberate publication, signed-out reads and revocation. Restore the paired backup before relying on the recovery plan.
- Check physical phones, zoom, keyboard navigation, assistive technology and reduced motion. Record where first-time owners hesitate. Automated browser coverage cannot establish physical-device usability.
- Ask owners of older installations to review shared aliases and public list captions. Private collection status alone cannot hide metadata explicitly included in a public list or diary.
- Keep optional services simulated until their individual reviews are complete. Coordinate any separate integration branch before combining changes. Obtain separate approval for contacting testers, publishing, tagging, merging or deployment.

### Hosted rehearsal record

Use an approved disposable project and synthetic records. Keep operational details outside the repository. Record the commit, schema history, outcome and cleanup for each step.

| Check | Pass condition | Status |
| --- | --- | --- |
| Owner access | The allowlisted owner can sign in. A second synthetic account cannot read the owner library. Public signup stays disabled. | Pending |
| Recovery | The email link opens at the intended HTTPS site. The owner can reset the password and sign in. The used link no longer works. | Pending |
| Sharing | A separate signed-out session sees only explicitly published items. Revoking one removes it from browse, search and direct links. | Pending |
| Restore | Restore the paired snapshot on a duplicate. Compare counts, progress, notes and visitor visibility before and after replaying the upgrade. | Pending |
| Operations | Review HTTPS, caching, rate limits, timings and backup sizes. Confirm a failed save is never acknowledged during an outage. | Pending |

Pause for any disclosure, missing data or unexpected external action. The [device trial](private-beta.md#device-trial-record) remains a separate human check.
