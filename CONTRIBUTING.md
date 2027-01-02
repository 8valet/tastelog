# Contributing

Open an issue describing the concrete behavior before proposing major changes. Keep the single-owner model, private/public separation, half-star ratings, and independent diary/current ratings intact.

Develop reusable library changes in TasteLog first. Follow the
[development plan](docs/development-plan.md); portfolio consumers adopt reviewed,
pinned stable versions through the [portfolio update process](docs/portfolio-updates.md).
Keep personal branding, artwork, credentials, and databases outside this source.
The current feature batch is unreleased; its final scope and version are pending.

Use Node 24 or newer, `npm ci`, then run `npm test`, `npm run lint`, `npm run typecheck`, `npm run build`, and the relevant Playwright tests. New UI flows should work with keyboard input, narrow phones, missing artwork, and reduced motion.

The unit test command uses `--no-wasm-code-gc` for short-lived test processes. Repeatedly opening and closing PGlite databases can trigger a [Node 24 WebAssembly crash](https://github.com/nodejs/node/issues/66366). Keep the workaround out of the app server and revisit it when the supported Node versions include the upstream fix.

Use synthetic test data. Never include API keys, passwords, cookies, recovery URLs, personal exports, logs from real accounts, or screenshots of private collections in issues, commits, or pull requests. Keep styles in the canonical CSS sources and regenerate the combined file.

## Reproduce a change

1. Start from a clean checkout and run `npm ci` and `npx playwright install chromium`. The test suite requires no Supabase account or .env file.
2. Run `npm run test:library:e2e -- 05-navigation.spec` for a short onboarding, search and mobile settings check. The fixture owns loopback ports 3211 and 3212. Run the full suite separately.
3. For styling changes run `npm run build:library-css` and include the generated stylesheet. Review both keyboard and phone layouts. For migration or container changes run `npm run test:compose` using a local Linux container engine. See [release checks](docs/release-readiness.md) for what it covers.
4. Include the behavior before and after, steps to reproduce, tests and any unverified environments in the pull request. For changes involving publication, check a fresh signed-out browser before sharing and after revocation. Use fictional records in screenshots.
5. Stage only intended files and run `npm run check:release`. Review the staged diff and media yourself. The scan checks a limited set of patterns in tracked working files.

Read the installed Next.js documentation under `node_modules/next/dist/docs/` before changing framework conventions. Keep dependency versions and the lockfile in sync.
