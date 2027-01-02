# TasteLog development roadmap

See the [private Android and release rehearsal](candidate-59-63.md) for the latest local work and open verification items.

This review covers the current single-owner, self-hosted product, including the [Harbor and Stremio handoffs](watch-apps.md). Persistent installations use Supabase. A fresh library starts empty with Movies, TV shows, Anime and Games. Enable Books, Manga & Comics or Music individually. Hiding a category changes navigation and recommendations. It preserves records and existing publication choices. Visit sharing settings to withdraw a public item.

The milestone hashes below identify local development checkpoints. This review combines them in one snapshot. Use the review branch commit to reproduce the candidate.

## Milestones

| Phase | Local endpoint | Scope and evidence |
| --- | --- | --- |
| 1 | `f5c1f7d` | Original seven audit fixes, including visitor previews and first saves |
| 2 | `337722d` | Extensible categories, catalog adapters and scoped previews |
| 3 | `fefe8af` | Monochrome Bookshelf default, optional Spotlight, Journal and accents |
| 4 | `49f218c` | Books, edition identity and private reading goals |
| 4.5 | `39e2b62` | Mobile cover grid with optional reading list |
| 5 | `c08f3dd` | Music, independent track and album entries, reviewed imports |
| 5.5 | `5954313` | Configurable categories and onboarding |
| 6 | `dda9284` | Owner-reviewed [Quick Add and progress](quick-add.md) |
| 6.5 | `52c2efc` | Tested desktop preferences, cover density, day groups, repeat logging and calendar |
| 7 | `43bfe40` | Capability registry and per-device choices, explicit grants and disabled states |
| 7.1 | `d180d15` | Typed incoming hints and external detail links verified locally. Add-only watchlist simulation |
| 7.2 | `738b1b3` | Listener-scoped Octo mock with private reports, refresh, selective saves and disconnect |
| 7.3 | `d958436` | Independent browser and mobile share prototypes. Popup and redirect verified with synthetic inputs |
| 8 | `7d9ab65` | Defining favorites, private entry goals, likes, captions, ranked lists, personal covers and catalog privacy fixes |
| 9 | `7014f46` | Explainable local suggestions with optional mood, time and tag filters alongside the fair random picker |
| 10 | `79823c3` | Monthly and annual memories, private detail and an optional revocable public counts card |
| 11 | `7754106` | Disabled community lab with fictional profiles and ephemeral interactions |
| Review | `00d3eca` | Privacy regressions, row captions, per-category recaps, previous genres and capacity rehearsal |

## Homepage through beta

The first pass is on `codex/tastelog-phase12`. Local completion and rehearsal continue on `codex/tastelog-readiness` from `20d2083`. The [review guide](phase12-review.md) explains what can be tested locally and which checks still require another environment.

| Phase | Status | Scope |
| --- | --- | --- |
| 12 | Implemented locally | Monochrome homepage, defining covers, visible reading progress and compact Continue |
| 12.5 | Implemented locally | Direct title links, Quick edit, full editor, episode coverage, diary history and lists |
| 13 | Local logging pass | Progress and undo on Spotlight and title pages using the shared Quick Add commands |
| 14 | Local import pass complete | CSV and MyAnimeList XML review, exact repeat dates, conservative duplicate handling and private diary inserts |
| 15 | Local insights | Twelve weeks of activity, ratings, logged minutes, creators, genres and waiting titles by category |
| 16 | Local calendar complete | Review a local regional schedule, approve individual dates and opt into homepage reminders. No live feed or push service |
| 17 | Simulations complete | Harbor add-only failure recovery and listener-scoped Octo checks. Browser handoff tested locally. Physical devices and live services remain unverified |
| 18 | Local rehearsal complete | Upgrade, rollback, re-upgrade and backup restore in disposable PostgreSQL. A hosted rehearsal is separate |
| 19 | Local walkthrough ready | [Offline review](local-beta.html) with fictional fixtures and structured feedback. No testers contacted or public beta launched |
| 20 | Local navigation pass | Monochrome collection, title links, press-and-hold actions, quick edits, cross-category search and six settings sections |
| 21 | Local self-hosting pass | [Guided installation](guided-install.md), migration history, configuration checks, private samples, standalone build and Compose configuration. Local container verification follows in Phase 23 |
| 22 | Implemented locally | Monochrome onboarding, keyboard and touch refinements, route headings and accessible section names |
| 23 | Local rehearsal | Docker Compose, readiness and simulated outage, PostgreSQL upgrade, dump, restore and re-upgrade |
| 24 | Local checks | Visitor response checks, artwork referrer privacy, indexed library search, release file checks and synthetic benchmarks |
| 25 | Local candidate | Fictional demo and screenshots, contributor workflow and [release review](release-readiness.md). No publication |
| 26 | Owner trial ready | [Local private beta](private-beta.md) with an empty isolated library, seven guided tasks and private feedback summaries. Human results, physical devices and hosted verification pending |

## Owner beta refinement

- **26.5** Arrange Home and categories, check the live order, group small shelves, and replace covers and wide artwork privately.
- **27** Personalize profiles with banners, taglines, shelf labels, defining favorites, optional counts and milestones. Export a local profile card separately from publishing.
- **28** Reduce manual entry steps, suggest possible duplicate titles, recall recent searches within the current session and update a page of private titles with undo. Keep the mobile cover grid first.
- **29** Record owner feedback, run the [local trial](private-beta.md) and check fixes with fictional records. Further tester reviews, assistive technology checks and physical phone sessions remain open.

## Release preparation

| Phase | Local deliverable | Remaining evidence |
| --- | --- | --- |
| 30 | Isolated first-save and cross-session tests with independent cleanup and title-specific assertions | Run the same suite on the intended GitHub commit |
| 31 | Desktop activity layout, accessible empty headings, keyboard access to the diary title picker and compact catalog settings | Physical touch, zoom and assistive technology trials |
| 32 | Check private samples, individual publication and revocation across all categories, then rehearse local database recovery | Disposable hosted authentication and recovery |
| 33 | Updated demo media, notices, provider fixture checks and [release notes](release-readiness.md) | Review assets, coordinate independent work and verify remote CI |
| 34 | Separate assisted and unaided outcomes in the [private trial](private-beta.md) | Consenting human sessions, triage and an explicit release decision |
| 35 | [Installable phone app](phone-app.md) with monochrome Bookshelf, optional Spotlight and Journal, touch navigation, private reading updates and offline recovery | Verify install, system sharing, assistive technology and interrupted sessions on physical phones |
| 36 | [Daily phone use](phone-app.md#quick-add-diary-and-lists) with local search, session shortcuts, a favorites picker, compact diary and lists, and per-device display choices | Check real keyboards, one-handed use, screen readers and app resumption on physical devices |
| 37 | [Migration center](migration.md), welcome shortcut, column mapping, private bulk import, duplicate review, undo and cover review | Validate additional exporters using consented, redacted schemas |
| 38 | Daily favorites, anniversaries, recommendations, diary timeline, milestones and a downloadable taste card | Review suggestions with returning users |
| 39 | [Guided Compose installation](guided-install.md) and a disposable one-command tour | Persistent storage and authentication still need Supabase |
| 40 | History scan, cross-browser automation, privacy, capacity and recovery rehearsals | Verify remote CI, CodeQL and hosted recovery |
| 41 | [Fourteen-task local beta](private-beta.md) and anonymous structured feedback files | Owner trial, then consenting human sessions and triage |
| 42 | [Product tour](index.html), refreshed demo, documentation and [release checklist](release-readiness.md) | Review the final candidate, external checks and obtain explicit publication approval |

The [collection follow-up](release-readiness.md#collection-and-compatibility-checks) improves search recovery, mobile filtering, cover alignment and keyboard focus. Choose the [populated trial](private-beta.md#explore-a-populated-library) to explore all seven categories or start empty to evaluate onboarding.

## Final preparation

The [Phase 45 review](release-readiness.md#local-candidate-after-phase-45) covers the original Android HTTPS client, packaged owner sign-in and saves, Harbor film routing, and expanded owner and visitor regressions. The mobile client and the optional Harbor patches have separate installation requirements.

| Phase | Implemented in the local candidate | Open checks |
| --- | --- | --- |
| 43 | [Seven-day trial](private-beta.md#try-it-over-seven-days) with resumable answers, prioritized follow-up and a simulated week spanning all categories | Independent human trials, everyday use and review of actual feedback |
| 44 | Local date rollover, import metadata and edition safeguards, retries, backup and browser checks | Independent Steam reconciliation, physical devices and a disposable hosted rehearsal |
| 45 | [Interactive sample](demo.html), staged static tour, release notes and [announcement drafts](launch.md) | Remote checks on the final combined revision, approval and publication |

## Native Android and local release checks

The [Compose app](../android/native/README.md) has its own package and an offline demo. The [local rehearsal report](candidate-59-63.md) records which tests used a phone, an emulator or a simulated service.

| Phase | Local result | Remaining evidence |
| --- | --- | --- |
| 46–58 | Native Bookshelf, Quick Add, diary, list editing, offline recovery, app lock, reminders and cover grid improvements | Broader device and independent daily use testing |
| 59 | Isolated phone benchmark and fewer long gaps between the first displayed frames | First draw took longer. Check touch response by hand and repeat on a 60 Hz device |
| 60 | Adaptive profile and dock, calendar touch targets and accessible reorder actions | Physical TalkBack navigation and older Android versions |
| 61 | Harbor owner and watchlist checks, optional local Octo summary preview | Rebuild and test the isolated Harbor fork. Confirm a listener-only export for live Octo data |
| 62 | Track native code and tests, update dependencies, check APKs and extend the release scan | Remote Kotlin analysis, toolchain compatibility and binary notices |
| 63 | Local web, Android, Docker and PostgreSQL rehearsal with fictional data | Hosted recovery email, independent feedback, remote checks, signing and explicit release approval |

## Future work · Phases 64–73

These proposals are deferred. They have no delivery date and do not block review of the current product. Managed hosting, billing and further Octo work remain out of scope.

| Phase | Proposed work |
| --- | --- |
| 64 | Separate library storage from Supabase-specific behavior while preserving access controls |
| 65 | Offer a standalone installation with persistent SQLite storage |
| 66 | Guide first-time users through choosing a storage location |
| 67 | Configure and verify optional catalog connections in the interface |
| 68 | Allow interchangeable metadata providers without losing personal history |
| 69 | Automate backups and verify restores and transfers between databases |
| 70 | Pair Android devices by QR code and improve synchronization |
| 71 | Simplify installation and updates with a one-click installer |
| 72 | Expand troubleshooting and AI-assisted setup instructions |
| 73 | Rehearse the expanded installation options and prepare release materials |

## Current review priorities

1. Rehearse the entire upgrade and rollback with disposable hosted infrastructure. Review existing alternate titles and public artwork before inviting a limited group of self-hosters.
2. Establish a native extension and mobile device test matrix. Keep Harbor watchlist changes add-only and independent providers optional. See the [connector review](provider-review.md) and [companion guide](companion-review.md).
3. Measure onboarding time with consenting testers, keyboard-only navigation and assistive technology. Require reliable dates and appropriate rights before connecting a live regional calendar. Notifications require separate opt-in.
4. Keep community activity fictional pending [ownership, abuse and operating decisions](community-review.md). Keep the self-hosted core free of paywalls.

See [architecture](architecture.md), [acceptance notes](roadmap-progress.md) and the [handoff](handoff.md) for verification boundaries.
