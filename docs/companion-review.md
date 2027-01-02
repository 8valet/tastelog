# Phase 7.3 · Companion and mobile sharing

**Scope.** The standalone companion hands a supported catalog URL to TasteLog’s [owner preview](quick-add.md). The existing web editor handles title matching, status, rating, progress, saving for later and confirmation. Keep credentials, collection data and all writes inside TasteLog. No Steam companion changes are required.

## Try the desktop prototype

1. Use a separate disposable Chromium profile and a synthetic TasteLog installation. On the extensions page enable developer mode, choose **Load unpacked** and select the repository’s `companion` folder. [Chrome’s unpacked extension instructions](https://developer.chrome.com/docs/extensions/get-started/tutorial/hello-world)
2. On a supported detail page, invoke the extension deliberately. Supply only the trusted installation origin, such as `https://shelf.example` or `http://localhost:4321` for local development. Replace the example with your own origin. Never paste an access token, a user name or a password.
3. Confirm the intended destination and open the preview. Sign in to TasteLog if necessary. Check the proposed match and any hidden category or removed item before continuing. Close the preview to cancel. Enabling a category or restoring a record is a separate explicit change.
4. After the trial, remove the unpacked extension and discard the disposable profile. This workflow does not require publishing an extension or modifying a personal browser.

Chrome grants temporary access to the active tab after an explicit extension action. Navigation within the same origin can retain that grant. The companion should inspect the current URL only when invoked and discard it after the handoff. [Chrome activeTab documentation](https://developer.chrome.com/docs/extensions/develop/concepts/activeTab)

| Detail page | Identifier used |
| --- | --- |
| Stremio Web detail page | Validated movie or series ID, optionally a matching episode |
| TMDB movie or TV | Numeric ID within the corresponding category |
| MyAnimeList anime or manga | Numeric anime or manga ID |
| Open Library book | Edition ID ending in M |
| MusicBrainz artist, recording, release or release group | Entity and UUID |

Use a direct HTTPS page without a query string, custom port or credentials. Only Stremio Web accepts a fragment, limited to its detail route. A URL is untrusted input even when its host is recognized. Reject redirects, ambiguous page types and unsupported sites locally. Avoid forwarding unrelated metadata. The receiving application validates again. Preview URLs may appear in browser history and server logs, so only share public catalog identifiers.

**Other catalogs.** IMDb title IDs require a confirmed mapping to a supported type and provider. An IGDB page slug is not the numeric game ID used by the current Quick Add contract. A Steam AppID belongs to a separate namespace. For these pages use manual search or the existing, independent game workflow. Do not derive an ID by extracting digits from free text.

## Mobile feasibility

An installed web app can register a manifest `share_target` on supporting systems. Availability varies across browsers. Sending content with the Web Share API alone does not register a receiving app. Use the existing **Add title → Quick Add from a link** paste flow as the fallback. [MDN manifest reference](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Manifest/Reference/share_target)

For an OS picker trial, use an isolated device profile and opt into an installed owner-facing web app. Android often supplies URLs through the shared text field, sometimes through the title. Test real senders before claiming device support. [Chrome Web Share Target guidance](https://developer.chrome.com/docs/capabilities/web-apis/web-share-target)

Recommended receiving contract and release checks

- Register a same-origin landing page scoped to the owner app. Keep the visitor site and public profiles out of the handoff. Accept links only. Do not process files or fetch the submitted address.
- Accept exactly one supported URL. Handle URL and text fields, reject conflicts, repeated parameters, prose and unexpected destinations. A title alone should open manual entry if the target cannot be established.
- Prefer an ephemeral, bounded POST landing for free-form sender data. A GET route should receive only non-sensitive input. Never forward the whole share payload into a login return URL or add it to analytics. Keep only the validated catalog address for a review after sign-in.
- Require the same owner checks, revision handling and explicit save as Quick Add. An incoming share, retry, browser refresh or canceled sign-in must never write to the library automatically.
- Check keyboard focus, long URLs, empty app state, unsupported devices, app removal, repeated shares, expired sessions and the no-network fallback. Avoid promising an offline save when the server is unreachable.

## Verification scope

Run `node --test tests/companion.test.mjs` for synthetic URL handoff, rejection and manifest permission checks. The contract tests neither install software nor contact a catalog. Separately verify the popup in an isolated browser against a mocked page, inspect the owner preview and cancel before a second trial with a confirmed save. A desktop browser simulation cannot certify native phone share-sheet integration.
