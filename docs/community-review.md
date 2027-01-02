# Phase 11 · Optional community review

**Decision for the local candidate.** Keep each installation under one owner. Let the owner try a disabled-by-default simulation using invented profiles, reviews, lists and recommendations. Keep registration closed. The simulation should use no real library data and must never deliver messages, create subscriptions or publish anything. This is a design review and acceptance specification. Consult the verification report for the checks actually run.

## What the public products suggest

These observations come from public pages and product documentation. The proposed TasteLog interactions are design recommendations.

| Reference | What to adapt |
| --- | --- |
| Letterboxd separates marking a film watched from logging a dated viewing. [Diary actions](https://support.letterboxd.com/hc/en-us/articles/15178778774543-What-s-the-difference-between-marking-a-film-watched-and-logging-it) | Require a separate, deliberate choice to share an entry. Do not announce status changes, imports or backfills. |
| Backloggd documents filters for game logs, lists and reviews. [Activity controls](https://backloggd.com/changelog/1_10_4) | Default to chronological activity with one compact filter. Keep every post tied to its original source. |
| Serializd shows reviews tied to episode releases. [TV reviews](https://www.serializd.com/) | Display season and episode range before any review text. |
| StoryGraph associates reactions with reading progress. [Buddy reads](https://roadmap.thestorygraph.com/changelog/buddy-reads-) | Keep spoiler text collapsed until deliberately revealed. A page number for one edition cannot reliably predict a reader’s position in another. |
| Goodreads describes comparing books between friends. [Compare Books](https://www.goodreads.com/blog/show/856-goodreads-hack-are-you-reading-compatible-with-your-friends) | Explain common taste through mutual, opted-in picks. Show the titles behind the match and omit percentages from tiny samples. |
| Last.fm uses listening history for recommendations. [Listening reports](https://www.last.fm/) | Keep automatic listening summaries private. Offer an explicit selection of one track for a recommendation. |

## Product and interaction design

Place the optional preview in owner settings. Keep the existing Bookshelf, mobile Cover grid, diary and Quick Add usable without it. Start with a short explanation such as “Fictional people and posts. Nothing leaves this preview.” Show one profile row per person with a text follow control and a reason to explore. Show the author, title, content type and date before the body. Use a single column at narrow widths and progressive disclosure for more actions. Keep reaction counts secondary.

Use separate actions for a personal favorite, a social like and a numerical rating. Let users draft a recommendation for a specific recipient, review the intended audience and discard it. For collaborative recommendations, model a shared shortlist with independent votes and explicit acceptance. A suggestion never inserts a record into someone else’s library.

Prefer native buttons, headings, lists and disclosures. Include the target name in accessible labels for repeated controls. Announce changes once, return focus predictably after a row disappears and keep focused controls above the phone dock. Preserve keyboard operation, contrast in monochrome and optional accents, reduced motion, and usable reading order at 320 CSS pixels. [W3C reflow guidance](https://www.w3.org/WAI/WCAG22/Understanding/reflow)

## Publication boundary

At the Phase 6 baseline, [server reads](../lib/library/server.ts) distinguish the configured owner from visitors. [Publication](../lib/library/model.ts) selects title metadata for independently shared records, lists and diary entries. A work in the public response therefore does **not** imply a public collection record. A public list can intentionally disclose a title whose notes and rating remain private. Never infer consent for recommendations, similarity matching or distribution from membership in this response.

For a future live feature, require an opt-in for each person and source object. Resolve the latest source visibility, deletion, recipient eligibility and blocks on each read. Return an explicit subset of [public fields](../lib/library/public-fields.ts). Omit private tags, notes, quotes, hidden progress, listening histories, provider provenance and connection details. Never recycle private text as a caption. On revocation, withdraw derived cards, previews, search results and cached counts. Republish only after renewed consent. Explain that previously copied material cannot be recalled.

## Architecture options

| Option | Benefit | Decision |
| --- | --- | --- |
| Local synthetic preview | Tests navigation and user expectations without collecting other people’s data | Recommended now |
| Separate invitation-only service | Centralizes access decisions, moderation and deletion while retaining independent self-hosting | Evaluate after the gates below |
| Federation among servers | Permits independent operators with cross-instance sharing | Defer pending remote identity, moderation and revocation guarantees |

## Gates before any live pilot

1. **Identity and ownership.** Define verified account enrollment, recovery, device revocation and installation ownership transfer. Keep stable opaque IDs independent of names. Separate the operator, library owner, moderator and visitor roles. Never confer library editing rights through following.
2. **Authorization and tenant isolation.** Derive the actor from the authenticated session. Check tenant, membership, object ownership and audience on every read and write, including jobs, media, exports, search and cache keys. Test independent tenants and anonymous users against default-deny database policies in a disposable environment. [Supabase row-level security](https://supabase.com/docs/guides/database/postgres/row-level-security)
3. **Moderation and abuse prevention.** Assign an operator, publish rules and an appeal process, restrict invitations and set per-actor limits on new relationships and recommendations. Provide a confidential report queue with minimal evidence, triage ownership, escalation, response targets and audited actions. Avoid unsolicited direct messaging.
4. **Blocking.** Sever relationships both ways, suppress interactions, hide authored items and prevent new recommendations. Unblocking must not restore old follows. Explain that publicly accessible content remains readable while signed out. [Letterboxd’s blocking limitations](https://support.letterboxd.com/hc/en-us/articles/15178674220431-Can-I-block-another-member)
5. **Privacy and deletion.** Review audience defaults and export, withdrawal and account erasure paths. Specify retention for reports, backups and logs. Remove references, reactions, cached cards, pending deliveries and similarity data, then test restoration without reviving revoked content.
6. **Hosting and cost.** Estimate storage, feed reads, delivery queues, egress, backups, moderation hours and on-call workload against a bounded invite cohort. Set spending limits, ownership, rollback procedures and an emergency shutoff. Keep all ordinary library features available through an outage.

## Synthetic acceptance checks

- With the feature off, verify unchanged owner navigation and visitor responses. With it on, check that visitor preview and signed-out routes still omit the simulation.
- Follow a fictional profile twice, verify one relationship, then unfollow. Check deterministic feed order, equal timestamps, empty results and no unrelated activity.
- Toggle a like and reveal a spoiler by keyboard. Verify no change to any collection favorite, rating, diary entry or private progress.
- Simulate blocking and revocation. Confirm removal of related activity, recommendations and similarity hints. Unblock without restoring the relationship. Confirm a report simulation never claims delivery.
- Use invented private marker strings across two synthetic owners. Ensure no marker appears in the other account’s payload, markup, accessible labels or previews. Repeat for deleted and list-only titles. Check blocked items before calculating totals.
- Confirm that preview actions make no external requests, issue no library mutations and leave no retained draft after reset. Test narrow and wide screens, long titles, missing artwork and reduced motion.

Live pilot gates remain open until each has independent implementation and evidence. No community migration, external account or hosting change is authorized by this review.
