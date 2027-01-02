# Install and maintain TasteLog

TasteLog runs as a single-owner web app. Docker Compose runs the web server. You supply a Supabase project for PostgreSQL and authentication. Run setup and upgrades from a trusted workstation with Node.js 24 or newer and npm, in the checkout you intend to run.

## Choose a setup

Use one canonical address across devices. Follow the [proxy configuration](deployment.md#site-origin-behind-a-proxy) for a phone-accessible HTTPS address. A health response alone does not verify sign-in or saving.

- **Preview** with `npm run try` in a fresh checkout. It creates a disposable local library with simulated services and requires no hosted accounts. The 44 examples disappear on shutdown. Keep the trial and its test sign-in on loopback.
- **Keep a library** with a dedicated Supabase project, a confirmed owner and a local Docker engine. After step 1 below, run `npm ci` and `npm run self-host`. Follow the same setup prompts. The command checks the local Docker context and resolved Compose configuration before reviewing the database. Type `APPLY` only after reviewing pending migrations and your backup. Type `START` to build, start or update the web container after migration verification. Closing the prompt leaves completed changes in place.
- **Check an existing configuration** with `npm run host:check`. It checks the environment, loopback binding and Docker engine locally without running migrations or starting containers. Use `npm run doctor` for configuration only. Follow the upgrade procedure for existing installations.

The guided command runs the repository's Compose file with the credentials in `.env.local`. It skips shell overrides, rejects remote context overrides and requires an HTTP site origin to match the loopback port. For custom Compose files or an HTTPS proxy follow the manual steps below. Inspect `docker compose --env-file .env.local ps` after a failed start. A failed health check can leave a running container. Avoid posting raw configuration or logs in issues.

### Why persistent mode uses Supabase

The application depends on confirmed owner sign-in, recovery email, PostgreSQL roles, row-level policies and transaction functions. The local trial simulates authentication for testing. A standalone distribution would need its own hardened Auth, recovery mail, key management, backups and tested upgrades. The current Compose file packages the application only. Keep the trial isolated even when evaluating self-hosting.

## Start a new library

1. Create a dedicated Supabase project. Disable new user signups and anonymous sign-in. Create one confirmed email/password user and copy the user UUID. Configure the site and recovery URLs using the [owner setup guide](setup.md).
2. Run `npm ci` including development dependencies, then `npm run setup`. Supply the site origin (default `http://localhost:3000`), Supabase project URL, publishable key and owner UUID. Use HTTPS outside loopback. Never use a privileged key as the publishable key.
3. Setup creates `.env.local` once. If it already exists, setup reads it and leaves it intact. Check [the example](../.env.example) for optional provider settings. Keep local configuration private.
4. Choose to review database installation. At the hidden prompt, enter the direct or session-pooler PostgreSQL URI for the same project, including the database name. Percent-encode special characters in the password. Omit query options and fragments. Remote connections verify TLS certificates. If a private CA is required, supply its trusted certificate via `NODE_EXTRA_CA_CERTS` before starting the CLI.
5. Verify the database target and review the pending filenames. Type `APPLY` to install and allowlist the owner. Declining leaves the database unchanged. To resume, run `npm run setup` again.
6. Run `npm run doctor`. It checks the site and project addresses, public key format, owner ID and paired Twitch settings. If configured, it also checks the book and music contact addresses and the Trakt callback and key format. It lists configured catalog categories without printing credentials. It makes no network requests. To check an actual lookup, follow the [integration guide](integrations.md) for the provider you chose.

The maintenance URI is separate from the owner's sign-in. Keep it out of files, build arguments and web server configuration. An automated job can supply `TASTELOG_SETUP_DB_URL` to the migration process alone. The web server never runs migrations at startup.

## Run the app

For local development use `npm run dev`. For the standalone web server with Docker Engine and Compose running, use the following commands instead.

```sh
docker compose --env-file .env.local config --quiet
docker compose --env-file .env.local up --build -d
docker compose --env-file .env.local ps
```

The default binding is `127.0.0.1:3000`. For another local port set `TASTELOG_PORT` and adjust `SITE_URL` and Auth URLs together. Rebuild after changing public settings. For remote access, configure an HTTPS proxy with the matching site origin. A container must be able to reach the supplied Supabase URL. Inside a container, localhost refers to that container.

- Check [/api/health](http://localhost:3000/api/health). HTTP 200 means app configuration and a zero-row anonymous request to the public projection succeeded. A 503 calls for checking configuration, migrations, network access and the project key. The probe does not test login, writes, mail delivery or external catalogs.
- Sign in at [/admin/library](http://localhost:3000/admin/library). A new library starts empty. To try it, choose **Try a sample library**, review and confirm **Add private samples**. This adds one fictional entry per enabled category. Remove them individually when finished.
- Reload after saving a private entry. Verify it is absent in a separate signed-out [/library](http://localhost:3000/library) session. Review visitor previews and disclosure settings before publishing anything.

## Upgrade an existing library

Pause writes, including imports. Keep a recoverable snapshot of the database, owner authentication data and migration history, the matching app revision, private configuration and encryption keys. Save a complete private JSON export from **Settings → Data and backups** as a second recovery option. Keep these backups separate from the checkout. Verify restoration in an isolated environment.

From the reviewed new checkout, run `npm ci`, `npm run doctor` and the preview command below. Confirm that the same project and owner are configured.

```sh
npm run db:migrate
npm run db:migrate -- --apply
```

Run the second command only after reviewing the first. The installer checks the owner, locks the migration transaction and compares filenames and checksums with `tastelog_setup.migrations`. An error rolls back the transaction. If the connection drops, check status again before retrying. Investigate discrepancies using the original SQL files and installation history.

### Adopt an existing manual installation once

A manual database has no installer history. Verify exactly which consecutive [SQL files](../supabase/migrations/) were already applied from the first file onward. The baseline records those files as completed without replaying them. It cannot verify the historical SQL for you. Stop if the history is uncertain or customized.

Only for a database confirmed through `202612240003_music.sql`, the commands are

```sh
npm run db:migrate -- --baseline=202612240003_music.sql
npm run db:migrate -- --baseline=202612240003_music.sql --apply
```

For an earlier database substitute the exact last applied filename in both commands. Review the preview before applying. The apply step also runs any later pending migrations. Omit the baseline on subsequent upgrades.

### Verify or recover

Rebuild and restart the matching app. Repeat the health, sign-in, save, private visibility and visitor checks before allowing normal writes. Verify existing shared items against the pre-upgrade view.

If verification fails, pause the new app and preserve any later edits separately. Restore the pre-upgrade database including the migration history, matching Auth state, app revision and configuration together. Recheck owner and visitor views. Older apps can reject newer documents. Restore newer JSON exports only into a compatible schema after reviewing the restore preview. Never remove unfamiliar fields or edit the migration history to force a downgrade.
