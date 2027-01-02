# TasteLog · Phases 59–63

Android Build 18 at `3e55bf9deb09e361e2dc8fd62d2fe98237395961` adds a compact layout fix to the main batch `9ad1446`, following the private native checkpoint `091cc1f`. This is a local evaluation build. No schema migration, server configuration change, provider activation or public release is part of this batch.

## 59 · Android swipe starts

The [isolated scroll benchmark](../android/native/QA.md#isolated-scroll-benchmark) renders the grid with 1,300 generated titles, embedded JPEGs and illustrated fallback covers. It runs in a separate, optimized application with no network permission. The test used a physical Android 17 phone, portrait orientation, an 8.33 ms nominal frame interval and 435 ms upward swipes. Each pass included three gestures with a pause between them and a return to the top. The first run used four passes and the second used six. The comparison used the same fixture and phone, measuring the baseline, the Build 17 candidate and a return to baseline. Build 18 keeps the same grid code. Each implementation ran for 30 swipes. We measured the first four intervals per swipe.

| Measurement | Previous grid | Candidate |
| --- | ---: | ---: |
| Opening intervals longer than 12.5 ms, run 1 | 5 / 48 | 1 / 48 |
| Opening intervals longer than 12.5 ms, run 2 | 10 / 72 | 2 / 72 |
| Median presentation interval in each run | 8.33 ms | 8.33 ms |
| Median time to complete first rendered frame | 10.33 ms | 14.02 ms |
| First rendered frames over deadline | 27 / 30 | 28 / 30 |
| Frames over deadline across all gestures | 43 / 3,097 | 29 / 3,071 |

Across 30 swipes per version, 15 of 120 opening intervals exceeded 12.5 ms on the previous grid and 3 of 120 exceeded it on the candidate. The grid prepares press feedback when a cover becomes visible. This removes a separate setup step from the initial touch. We kept this change because the gaps between the first five displayed frames decreased in both runs. The median first draw took 3.69 ms longer. The first frame can still show the resting grid, so a comparison based only on that draw cannot establish touch latency. A grid-specific high frame rate hint produced seven long gaps in 48 intervals and was removed.

Local [FrameTimeline](https://perfetto.dev/docs/data-sources/frametimeline) samples included opening frames marked non-animating, on-time presentations and queue buildup. Queries were restricted to the benchmark process. The raw trace stayed in memory. Local logs contain timing measurements and benchmark frame identifiers only. These results do not prove that every swipe is smooth. Assess the first movement by hand on additional devices, including one with a 60 Hz screen, before making a general performance claim.

## 60 · Readability and interaction

The Bookshelf and alternate home layouts share actions that wrap on narrow screens. When a seven-column date grid cannot provide full-size touch targets, or when the font scale exceeds 130%, active dates use labeled rows. The Bookshelf header stacks counts at higher text sizes. Bottom navigation labels adapt to their tab width to keep words intact. Assistive technologies can announce the position of available list items and move them without dragging. Test coverage includes a narrow home header at double text size, a leap-day selection and accessible reorder boundaries. Still to check are physical TalkBack navigation, older Android versions, additional display sizes, iOS web installation and independent first-use feedback.

## 61 · Optional integrations

- [Harbor](../companion/harbor/README.md) checks the configured preview destination, rechecks the active owner after confirmation and verifies a watchlist addition by reading it back. Both fork patch variants were exercised with simulated profiles, including cancellation, duplicate clicks, profile changes and storage failures. Existing installations need a rebuild of the isolated fork for end-to-end verification. The companion remains optional.
- [Octo](provider-review.md#local-octo-report-format) accepts a [fictional example](../public/library/octo-example.json) or a matching local listener summary. Enable local reports in the owner's optional integrations, then use the instance and listener aliases and the matching period. Only an explicitly selected track proceeds to Quick Add. TasteLog does not create plays automatically, poll Octo or store the report on the server. Live syncing requires a documented, narrowly scoped listener export or API.
- The local rehearsal used simulated catalog services and no connected accounts. Steam development stays separate. Neither the Steam checkout nor personal library data was used in these tests.

## 62 · Consolidation and tooling

The Compose source, tests and Android configuration are now tracked in the private code history. The release scan reports any untracked, non-ignored files and rejects additional profiling artifacts. The Android verifier checks package identity, signatures and network separation. The workflow now covers Android builds and Kotlin analysis for the next authorized remote review.

Radix Select, PGlite and Playwright received patch updates. Both npm audits returned zero findings. ESLint 10 passed an isolated lint trial, but the installed Next.js import, JSX accessibility and React plugins declared incompatible peer ranges. Retain the pinned ESLint 9 toolchain until that combination is supported. It is deprecated. The clean web rehearsal also passed with dependency lifecycle scripts disabled. No new script approvals were granted. The Android runtime graph resolved offline. Android lint still reports ten version suggestions. Prioritize compatibility testing for framework upgrades and review the resolved notices before distributing any binary.

## 63 · Local release rehearsal

| Check | Result |
| --- | --- |
| Web model, API and database | 125 passed, plus lint, production build and type check |
| Browser scenarios | 99 Chromium, 69 cross-engine, 6 PWA, 3 offline tour and 2 simulated catalog checks passed. Suites overlap. |
| Docker and PostgreSQL | Fresh installation, upgrade, backup, restore, re-upgrade, owner sign-in, JSON writes, compressed restore, origin rejection, health, runtime user and simulated outage passed |
| Capacity | Synthetic 10,904,728-byte export and 310,197-byte restore payload. The local index benchmark passed. |
| Android | 58 native and 5 original-client JVM tests passed. Local APKs and the offline benchmark were built and verified. |
| Android emulator | All 32 Build 18 tests outside the isolated reminder case passed on a clean emulator. The Build 17 suite passed 32 tests including reminder delivery and cancellation in a separate package. These suites overlap. |
| Optimized Build 18 | Checked the fictional library at 360 dp and at 320 dp with double text size. Opened the packaged APK on a clean emulator, entered the demo, scrolled the grid and opened Midnight Ferry. |
| Source review | The scan at `9ad1446` covered 391 files and 1,112 historical blobs with no alerts. These are pattern checks and do not certify media rights or production security. |

One Build 18 run ended when the host emulator exited during the navigation cases. The clean rerun used the same APKs with software rendering and Vulkan disabled. This establishes that the tests passed on that configuration. The emulator exit remains unexplained.

## Rollback and outstanding evidence

No migration is needed for this batch. Revert the application and matching configuration together if a rehearsal fails. Keep the verified backup and any newer unsynced edits separate. Disable optional connectors independently. Never uninstall a signed-in phone client as a routine rollback. Export pending edits first and verify they are recoverable. An older Android version code can require a separately built recovery APK.

This rehearsal ran privately with a development-signed APK. A disposable hosted HTTPS environment, delivery to an external recovery inbox, real provider approvals and installed-fork testing remained outside the local rehearsal. We removed the temporary phone benchmark and verified that the signed-in Build 16 APK was unchanged. Remote GitHub CI and CodeQL, production signing, release approval and any Steam reconciliation remain separate. The rehearsal included no public upload, deployment, release, tag, production data change or provider login.
