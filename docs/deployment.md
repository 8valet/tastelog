# Deployment

For a container installation, see the [guided Compose setup](guided-install.md#run-the-app). Run the [local release checks](release-readiness.md) with synthetic data before reviewing a hosted deployment.

Tastelog needs a Node.js server; a static export cannot run authentication, catalog lookups, or database writes. Deploy your own instance. The repository does not deploy automatically or reuse the original portfolio's hosting/database.

## Node hosting

Use Node.js 24 or newer. Install from the lockfile, set the environment variables from `.env.example`, then build and start:

```sh
npm ci
npm run build
npm start
```

`next start` listens on port 3000 by default. You can pass a different port with `npm start -- -p 3100`. Use a trusted HTTPS reverse proxy in production and keep the app origin consistent with Supabase recovery and Trakt callbacks. Production auth cookies are secure and require HTTPS.

### Site origin behind a proxy

Set `SITE_URL` to the browser origin, including any non-default port. Keep it identical at build time and runtime. Configure the trusted reverse proxy to preserve the external `Host`, replace client-supplied forwarding headers and set `X-Forwarded-Proto` to the actual external scheme. Keep the internal HTTP port on loopback. The JSON and compressed backup endpoints check the configured origin against both the request host and browser origin. An internal Docker hostname cannot substitute for the browser origin.

If sign-in shows an origin error, compare the address bar to `SITE_URL` and check the proxy headers. In particular, use the same loopback name everywhere. Switching between `localhost` and `127.0.0.1` changes the origin. Run `npm run test:compose` with Docker available to exercise a separate synthetic stack.

## Vercel

Import your own fork/repository as a Next.js project. Use the repository root, Node 24 or newer, `npm run build`, and framework output defaults. Add your own environment values before building. No `.vercel` project identity or deployment credentials are included.

Set `SITE_URL` to the production HTTPS origin. Configure the exact password-reset URL in Supabase. If using Trakt, its registered callback and `TRAKT_REDIRECT_URI` must use the same origin. Settle the production domain before connecting Trakt; preview domains should use separate settings or leave Trakt disabled.

## After deploying

1. Visit `/library` signed out and confirm no private titles are shown.
2. Sign in at `/admin/library`, add a private title, refresh, and confirm it persists.
3. Publish a title deliberately and verify only its intended fields appear signed out.
4. Check a second device and password recovery.
5. Test each optional catalog and Trakt connection with your own credentials.

The app sends `private, no-store` for library responses. Do not add shared caches in front of owner pages or APIs. Keep public signups disabled and leave database RLS enabled. Rebuild when changing `NEXT_PUBLIC_` variables.
