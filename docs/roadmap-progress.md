# Roadmap implementation log

## Phases 37–45 · Trial and release preparation

- The [migration center](migration.md) imports private batches with duplicate checks, mapping, undo and edition information. Home follows the viewer's local date. Insights includes milestones and an aggregate taste card.
- The [guided installer](guided-install.md) checks local Compose and keeps persistent setup separate from the disposable trial. The [week-long review](private-beta.md#try-it-over-seven-days) can be resumed from a structured feedback file.
- The [interactive example](demo.html) and [launch kit](launch.md) are ready for local review. See [release evidence](release-readiness.md) for the tested revisions and outstanding human, hosted, device and publication checks.

## Phase 36 · Daily phone use

The [phone guide](phone-app.md#quick-add-diary-and-lists) covers local cross-category search, explicit catalog lookup, reading and session shortcuts, collection counts, favorites, diary filters and list previews. Display switches are local to the browser. Bookshelf, Spotlight, Journal, publication rules and the database format stay the same.

The phone workflow suite exercises touch, narrow screens, keyboard focus, accessibility checks, disabled storage, undo and private saves with synthetic records. Physical installation and device testing remain separate.

## Phase 35 · Installable phone app

The [owner phone experience](phone-app.md) uses the current workspace choices. Bookshelf stays the monochrome default. Spotlight has touch and keyboard navigation. Journal groups dated entries by calendar day. The mobile title page, collection shortcuts and reading sheet use existing records and publication rules. The new reading progress command preserves quotes and private notes without changing the database schema.

The production service worker handles only workspace navigations. A cold offline launch contains no library data. An open tab can browse its existing snapshot and hold one progress action for owner confirmation. The tests cover a stale revision, a retained reading form, explicit retry, private notes and undo. Device installation and live providers remain separate checks.

## Phases 26.5–29 · local beta refinement

The isolated application candidate is `37020e5`, following the first owner feedback fixes at `b100035`. No schema migration, external integration change, deployment or release is included.

### Owner feedback and fixes

| Observation | Change and check |
| --- | --- |
| Spotlight enlarged small posters | Keep the sharp poster bounded. A private wide image can fill the banner instead. Failed images fall back to an illustration, including before hydration. |
| Square album covers floated above captions | Use a record behind the sleeve in mixed shelves. Music-only grids stay square. |
| Empty strips appeared on posters | Fill the poster frame with a center crop. Preserve the original stored image. |
| Activity was hard to reach | Put it first in the default section order. Preview and save a different order without resetting existing choices. |
| Generic profile pictures felt limiting | Local picture cropping, a separate banner with adjustable position, and explicit profile publication. |
| Accent changes needed a save | Live, private color updates with a custom picker. Monochrome stays the default. |
| Ordering favorites was text-only | Preview artwork and reorder using touch, mouse or keyboard. The defining showcase can promote a title to the first slot. |

In the second pass, placing the bulk action before mobile titles pushed the first cover below the existing layout threshold. The action now follows the page of results on phones. Banner and avatar tests use distinct accessible names. The [review guide](private-beta.md) accepts eleven structured tasks and the summary tool still reads older reports.

### Verification and remaining work

The final local runs passed 101 unit and database checks, 74 Chromium scenarios, type checking, lint and a clean production build. A synthetic preview covered 52 private titles in seven categories, 29 diary entries and three lists. A separate signed-out session saw zero titles. Simulated touch changed Spotlight picks and reordered Home without saving. Reduced-motion checks at 320, 390 and 1280 CSS pixels found no horizontal overflow or automated WCAG issues in the tested Home, profile, library settings, artwork and bulk selection states. Remote images were mocked or blocked.

Uploaded title artwork is private, embedded in backups and limited to 1,600,000 serialized characters across up to 500 entries. Profiles have separate image limits. Wide images and profile photos are re-encoded locally. Back up before testing a change of versions. Older builds with strict preference schemas may reject these optional fields. Use the matching build and pre-change backup for rollback.

Phase 29 remains open for human feedback. No tester submissions were inferred, and no invitations were sent. Physical phones, screen readers, real provider behavior and a disposable hosted rehearsal remain unverified. Follow the [release checklist](release-readiness.md) before expanding beyond local trials.

## Earlier implementation history

Baseline `dda9284` on an isolated branch, with ports 45761 and 45762 for disposable services. Preserve Steam at its independent baseline `893cca1`. No live deployments or accounts.

## Interaction prototypes and acceptance checks

- 6.5. Compare a permanent calendar sidebar with an inline calendar disclosure above the timeline. Use the disclosure to preserve the width of long reviews. Place secondary filters after the entries with a jump link. Group by local calendar date. Test undated items, phone layout and saved device choices.
- 7. Use settings disclosures for opt-in actions. Show provider status and exactly what leaves the device. Test disabled behavior, rejected URLs, repeated snapshots and disconnect. Use explicit preview links for companion actions.
- 8. Keep public profile curation separate from private goals. Review ordered titles and captions explicitly before publication and verify revocation.
- 9. Add a small optional rule picker inside the existing random picker. Always explain time estimates or missing data.
- 10. Use an editorial cover with a title, period, typographic counts and labeled bars. Keep the private report separate from an explicitly shared aggregate card. Test counts and revocation.
- 11. Keep the social prototype local and ephemeral. No real people, signup, outgoing requests or automatic publication.

### 6.5 · Diary and collection

Device preferences, calendar filtering, day groups and repeat logging passed a headless synthetic flow at nine viewport widths. Inspected diary and collection images. Moved repeat actions into the title column for narrow screens. Date strings use local noon for display, with no timezone conversion of stored dates.

### 7 · Provider permissions

A per-device preference and a separate user grant gate external navigation. Only explicitly supported or simulated actions may appear. Capability and cancellation checks passed. See [provider review](provider-review.md).

### 7.1 · Harbor

Confirmed typed IMDb preview parsing and provider-scoped detail URI generation. The stock watchlist demo is temporary. The [optional companion](../companion/harbor/README.md) adds a confirmed, local-only insert and a reverse Quick Add action. The TasteLog paste form accepts supported detail links without the patch. Verified duplicate adds. The isolated Windows 0.9.21 build accepted cold and warm requests, canceled cleanly, rejected an unexpected field and showed all three fictional entries. Harbor Community v1.0.3-beta also passed the isolated native trial with profile-specific storage. Its stock detail links work separately from the optional watchlist patch. See [the verification notes](../companion/harbor/README.md#harbor-community-103-verification) for the test conditions. OS handler registration remains unverified. Harbor can pass quickAdd=imdb with category and an externalId beginning with tt. Direct inbound URLs never trigger a remote write.

### 7.2 · Listening

An owner can choose fictional listening samples, refresh a bounded snapshot, select a track through Quick Add, and disconnect. Checked listener isolation, outage, replacement, no public leakage, retained track and no fabricated plays. Reviewed phone and desktop images. Live access and unavailable metrics remain gated.

### 7.3 · Companion

Verified allowlisted preview links and the temporary active-tab permission with four contract tests. Tested the popup using mocked Chrome APIs in isolated Chromium, and the mobile POST redirect with synthetic input. OS share-sheet registration and real extension installation remain unverified. See [installation guide](companion-review.md).

### 8 · Personal identity

Reviewed the identity shelf at phone and desktop widths. New favorites and goals start private. Only approved public titles may join defining favorites. Ranking and captions follow the list audience, with explicit disclosure and a confirmation for an immediate public list shortcut. Existing profile introductions, favorite ordering, featured shelves and current activity remain in place. Three new baseline regressions now pass for cross-ID alias privacy and bounded duplicate review. Personal covers are chosen from local illustrations.

### 9 · Local discovery

The existing fair spin keeps its original pool. A separate local ranking uses enabled categories, recorded preferences, activity age and optional personal estimates. The time filter excludes unknown durations. Tested explanations, narrow layouts, dismissal and keyboard/reduced-motion roulette. A year alone is inadequate for a release calendar. Defer notifications until a region-aware source and user permission flow are verified.

### 10 · Memories

Verified unique titles and additional visits, episode ranges, session minutes, pages, track and album separation. The profile can host one explicitly approved aggregate card for public diary entries only. Verified SVG download and automatic revocation when a public count changes. Private restoration already drops the entire published profile. Reported reading totals are opt-in inputs, never inferred from current position.

### 11 · Community lab

Inspected desktop and mobile renders and tested synthetic follow, feed, block and reset. No requests, persistent relationships or real account directory. See [community review](community-review.md).

### Final review · privacy, usability and capacity

Verified indexed search, public list captions in list view and removal of the final public reference. Added regressions for private recovery of shared cards and favorites, stale recap previews, removed captions, missing durations, hidden categories and a Harbor preview that leaves the library revision unchanged. The Harbor test checks the integration disclosure specifically because an unrelated cover design has the same name. Refined recap comparisons and kept browsing scores hidden in reports.

The capacity rehearsal verified a 10,904,728-byte synthetic JSON export and 310,198-byte compressed restore payload. The independent Steam fixture experiment preserved 143 lifetime hours after a 30-minute session and rejected the stale wishlist preview. The earlier seven audit scenarios remain in the suite.

### Handoff

Final checks passed for 82 unit and contract tests, 63 browser scenarios, 4 synthetic Steam checks, 11 catalog fixture checks and a separate ten-case preview run including a private sample restoration. Counts overlap. The local walkthrough embeds 17 screenshots. See the [handoff](handoff.md) and [roadmap](product-roadmap.md). No release actions were taken.
