# Independent quality review

This review covers the Phase 6 starting point at `dda9284`. It records risks and acceptance criteria for the roadmap branch. The final handoff should identify which checks passed on the resulting candidate. The review used local source, synthetic data and in-memory model calls. It involved no accounts, live providers, deployment or Steam workspace changes.

## Release gates

| Priority | Observation at the baseline | Evidence required before a public beta |
| --- | --- | --- |
| Blocker | Catalog matching can expose an old private title and its aliases through another title's public list membership. | Add a synthetic regression for the case below. Check the anonymous snapshot, indexed search and detail routes after the merge. |
| High | Adding a title to a published list from the title editor saves immediately. List-only metadata is intentionally public even when the collection record is private. | Warn before approving the new public membership. Make title-only exposure explicit in both edit paths. Removing the last public reference must revoke it from the visitor view. |
| High | The indexed preview carries preferences and the published profile, while private restore removes the published profile and resets item visibility. New forms of sharing need equivalent handling. | Test sign-out, visitor preview, restore, revocation and republishing. Revoke captions and pins when their referenced items disappear. Recompute any public recap using eligible published data only. Exclude provider tokens and cached history from exports. |
| High | The row-count limits and browser restore byte limits are independent. Long reviews, added fields and imports can outgrow recovery capacity. | Rehearse a restore with realistic text and the intended hosting limits. Keep a paired application and database backup. Test the rollback in isolation. |
| Medium | Duplicate suggestions materialize all matching pairs and mount them in Settings even when collapsed. | Bound the result set, skip empty comparison keys, and show a clear indication when only the first results are shown. Validate with repeated titles. |
| Medium | Owner-selected HTTPS covers can load from third-party hosts in the visitor browser. Public title metadata includes URLs. | Prefer built-in artwork or installation-local covers. Keep private paths and signed links out of shared fields. Explain third-party loading and verify missing-cover fallback. |
| Medium | The release scan reads tracked paths, skips several image types and checks selected patterns. | Inspect the actual intended file manifest and binary assets. Review `docs/demo.gif`, `docs/demo.webm` and `docs/screenshots/` for current UI, rights and privacy before distribution. Use synthetic media for replacements. |

## Reproduced private alias transfer

1. Save a private manual movie titled **Private draft**, with alternate title **Private alternate**.
2. Save a second private movie with a distinct catalog ID, no aliases and a public list containing only the second movie.
3. Confirm that the public projection contains only the catalog title and no alternate names.
4. Apply `reconcile` with the manual movie as source and the catalog movie as target. Keep the target record.
5. At the baseline, `publishState` returns both private strings in the public work's aliases. [The merge](../lib/library/model.ts) adds the strings to shared work metadata before [publication](../lib/library/public-fields.ts). Choosing a private collection status cannot protect fields already exposed by a public list.

Retain approved target metadata and preserve the old private names only in owner-controlled history. Test the same case with a publicly reviewed diary entry as the only public reference. Keep the existing behavior for titles deliberately added to public lists. A repair for new merges cannot infer the original intent of aliases already stored. Owners should review alternate names on previously merged, publicly referenced titles.

## Capacity sample

An in-memory run on Node 24.18.0 used 5,000 private active movies, 20,000 dated private watches with short reviews, and 1,000 lists of eight titles each. The compact JSON export was 8,407,293 bytes. Four successive trials of one rating edit plus public projection took 185, 183, 184 and 169 milliseconds. Each trial began with the same initial state. These observations exclude network, database, rendering and concurrent user load. The [capacity suite](../tests/library-performance.test.ts) exercises a separate mixed-media fixture and compressed restore.

At the baseline, 100 synthetic titles of the same name and year produced 4,950 duplicate suggestions. The quadratic growth occurs in [duplicate matching](../lib/library/discovery.ts). For new discovery and recap views, index works by ID once, aggregate in a single pass, and defer expensive processing until a view is requested.

## Handoff checks

- The baseline supplies a license, contributor and security guidance, deployment instructions, an authentication setup guide and CI. Verify all documented commands from a clean copy and reconcile historical release wording with the unreleased roadmap.
- Preserve the existing distinction between a private diary event and an explicit update to a shared collection item. Never reuse the owner-ranked overview as a source of public listening or recap metrics.
- Exercise [private restore](../lib/library/backup.ts), [profile pruning](../lib/library/shelves.ts) and [indexed previews](../supabase/migrations/202612240001_library_preferences.sql) together. Check both direct reads and rendered pages after reload.
- Verify that every new command leaves Steam summary fields and imported lifetime hours unchanged unless a game field was explicitly edited. A simultaneous change must invalidate a stale wishlist preview.
- Keep external providers and community features disabled until their separate authentication, ownership, terms, moderation and isolation reviews pass.
