# Database and owner setup

These are the manual SQL steps. For automated migrations and Docker Compose, see the [guided installer](guided-install.md). If you already use its migration ledger, run upgrades through that installer to keep the database history in sync.

## 1. Create your database

Create a Supabase project you control. In Authentication settings, disable new user signups and anonymous sign-in. Create one confirmed owner user with an email and a strong password in the Auth dashboard. Copy that user's UUID; the database password is a different credential from the owner's login password.

In the Supabase SQL editor, apply these files in order, once each:

1. `supabase/migrations/202610090001_library.sql`
2. `supabase/migrations/202610090002_trakt.sql`
3. `supabase/migrations/202610200001_public_visibility_projection.sql`
4. `supabase/migrations/202611160001_indexed_read_model.sql`
5. `supabase/migrations/202611160002_read_model_policy_tuning.sql`
6. `supabase/migrations/202611160003_preserve_curated_overview.sql`
7. `supabase/migrations/202611160004_public_preview_no_private_revision.sql`
8. `supabase/migrations/202611160005_preserve_preview_order.sql`
9. `supabase/migrations/202612240001_library_preferences.sql`
10. `supabase/migrations/202612240002_creator_search.sql`
11. `supabase/migrations/202612240003_music.sql`

Apply all eleven in order, once each. The Trakt tables can stay unused. The third migration removes accidentally retained private fields from older visitor snapshots. Migrations 4–8 add and maintain RLS-protected indexed reads, preserve curated overview metadata and the original title/record order, and fix anonymous preview access without reading the private state table. They backfill indexes from existing documents without changing those canonical documents. Do not rerun applied migrations.

For an installation with migrations 1–8 already applied, protect a paired database and application backup. Apply migrations 9, 10 and 11 in sequence. Migration 9 keeps existing documents and sharing choices intact. It moves the preview revision to owner-only metadata and sets the visitor revision to zero, including on direct reads.

For installations at migration 9, apply migrations 10 and 11 after taking a paired backup. Migration 10 adds author search and rebuilds search keys from the metadata already present in each scope. It does not alter the owner document, opt anyone into sharing, or move comics to Books. Existing customized category lists keep their selections. In Settings → Workspace, enable Books and save if it is missing. Visitor categories are separate under Settings → Profile.

At migration 10, take a paired application and database backup, then apply only migration 11. It adds indexed artist search and music type filtering. Existing records, presentation selections and privacy choices stay intact. On customized installations, select Music under Settings → Workspace. Public categories remain a separate choice. Music works without a catalog. See [Music](integrations.md#music).

Verify both previews and an ordinary revision-checked save with the old document shape. Upgrade all readers and writers before restoring a backup with presentation fields. Existing installations have no preferences or profile until explicitly provided.

Once a document includes new keys, older application versions reject it during strict validation. Keep incompatible writers offline. To roll back, use a compatible reader or protect subsequent edits and restore the paired pre-change database and application together. Never drop unknown fields to force an older writer to accept a document.

Then allowlist the owner, replacing the example with the UUID of the Auth user you created:

```sql
insert into public.library_owners(id) values ('YOUR_OWNER_USER_UUID');
```

The placeholder must be replaced with a real UUID before execution. Do not disable RLS to solve a setup error.

## 2. Configure the app

Copy `.env.example` to `.env.local` and fill in:

```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=YOUR_PROJECT_PUBLISHABLE_KEY
LIBRARY_OWNER_ID=YOUR_OWNER_USER_UUID
```

These are placeholders. Obtain your own URL and publishable key from the project's Connect/API settings. Do not use a service-role or secret key. The owner ID must match both Auth and `library_owners`.

The app checks the user's identity with Supabase before accessing owner data. Database row policies separately require the matching allowlisted owner. The public projection is available to visitors; unpublished records and private notes are excluded.

## 3. Set recovery URLs

For local use, set the Auth Site URL and allowlisted redirect to `http://localhost:3000/admin/library/reset-password`. Before production, change the Site URL to `https://YOUR_DOMAIN/admin/library/reset-password` and allowlist that exact redirect. You may keep a localhost redirect for local development.

The app does not send public recovery emails. To recover access, select the existing owner user in Supabase Auth and send a password recovery email. Open the newest link and continue on the reset screen. Default recovery fragments and custom `token_hash` links are supported. Keep the same owner identity and records. Supabase's default email sender has delivery and rate restrictions; configure SMTP if needed rather than bypassing authentication.

## 4. Run and verify

```sh
npm run dev
```

Open `/admin/library`, sign in, and add one title manually. Refresh to confirm it saved. Open `/library` in a signed-out browser: the title should remain hidden until you explicitly publish it. Try a second device after deploying to an HTTPS host.

## Choose your categories

A new owner starts with Movies, TV shows, Anime and Games. Tap a category on the welcome screen to turn it on or off. Choices save automatically. You can add a title right away without configuring a catalog.

On desktop open **Collection → Customize library**. On a phone, open **Library**, tap the category heading and choose **Customize library**. Check or uncheck categories, use the arrows to reorder them, then choose **Save categories**. Reset to defaults restores the four starter categories. You can also manage categories in **Settings → Workspace**. If every category is hidden, the Add button opens the category chooser.

This preference changes your workspace across devices. Hiding a category keeps its records, diary entries, list memberships, direct links, imports and backup data. It does not revoke publication or disconnect Steam. Use **Settings → Sharing** to review shared items and **Profile** to choose visitor categories separately. Existing and restored libraries retain their saved choices. Older documents without preferences still use all seven categories. No additional database migration is required.

## Check what visitors see

Open **Preview as visitor** from the owner workspace. The preview uses public data for browsing, search and title details. **Copy public link** copies the normal library address. Anyone with the link can see published items.

Logging a watch, read or finish for a shared title in the web form defaults to diary only. Choose **Also update my shared collection** if you want to change its public status. Updating the current rating is a separate choice. Diary visibility controls who can read the entry itself.

Use **Restore privately** for deleted diary entries and lists. Restoring an item does not republish it. Other shared lists or diary entries can still show the same title independently.

## Backups

In Admin, download a complete JSON backup before replacing data. A restore validates and replaces the state after review; preserve a pre-restore copy. CSV is a collection summary and cannot restore the diary or ordered lists.

The restore screen accepts existing indented exports and compact JSON backups. It reviews files up to 64 MB and checks the encoded restore request before confirmation. Requests of 4 MB or more use gzip. The server limits uploads to 6 MB and expanded requests to 32 MB. A hosting provider may have a smaller upload limit. Keep the original export for offline recovery if the screen cannot accept it.

To add a removed title again, use **Admin → Recently removed → Restore privately**. This keeps your rating and notes. Share the collection entry again explicitly if you want visitors to see it. Diary entries and lists retain their independent visibility.

New backups use `media-library` version 2 to preserve diary-only logging. Version 1 backups from both `media-library` and `aziz-library` remain readable. Keep a pre-upgrade backup because earlier versions cannot read the new format or diary-only event fields. The restore screen defaults to private. Choose to publish the previously public items only after reviewing the counts. Undo restores the prior library, including its sharing settings. Never commit a personal backup or recovery URL.

## Troubleshooting

- **Setup screen persists:** check all three database variables, the owner UUID, and restart/rebuild.
- **Login fails:** check the owner email/password, confirmed Auth account, configured owner ID, and matching allowlist row.
- **Saving fails:** check that all migrations were applied and the owner IDs match. Preserve the draft; do not disable authorization.
- **Catalog is unavailable:** manual entry still works. Add that provider's settings and restart.
- **Another device changed the library:** refresh and retry the retained draft. Revision checks prevent silent overwrites.

Official references: [Supabase SSR clients](https://supabase.com/docs/guides/auth/server-side/creating-a-client), [row-level security](https://supabase.com/docs/guides/database/postgres/row-level-security), and [redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls).
