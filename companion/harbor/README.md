# TasteLog and Harbor

TasteLog accepts Harbor Community and Stremio detail links without an extension. In **Add title → Quick Add from a link**, paste a detail address and review the title. No playback, progress, watchlist edit or login happens on paste. A fictional example is `stremio://detail/series/tt1234567/tt1234567:2:4`. IMDb series default to TV. For anime, prefer a MAL identifier or an explicit anime hint. Do not paste stream URLs or credentials.

Under **Settings → Integrations → Optional integrations**, enable external detail links and select **Harbor Community** for each desired category. This uses the fork’s native `harbor://detail` scheme. Paste `harbor://detail/series/mal%3A44` to try an anime preview. **Stremio system handler** preserves the older launch behavior. The operating system chooses the app. A manual record without a supported catalog ID has no direct link.

## Experimental two-way companion

The following actions require a **patched** Harbor. They are off by default in TasteLog. The ordinary watchlist demo is temporary and never leaves TasteLog.

- **Harbor → TasteLog**. Configure a trusted bare origin at build time and sign in there. On a supported movie or series, choose **Quick Add to TasteLog**. Check the destination, title, category, provider and ID before opening the preview. The companion ignores repeated clicks while the prompt is open and refuses changed destinations or extra fields. Saving still takes a separate action in TasteLog.
- **TasteLog → Harbor**. Only after installing the patch, enable **Enable Harbor companion requests** alongside the category preference. In title details, open **Harbor → Review Harbor add → Continue to Harbor**. Verify the external title and ID in Harbor before choosing **Add locally**. Any site can construct this request. The companion uses its own `tastelog-harbor://watchlist/v1` scheme. Leave this switch off on stock installations. The stock add-on installer is never the destination of a watchlist request.
- Harbor Community uses profile-specific storage. The community patch rejects active Nuvio storage, pending legacy migration and unavailable local profiles. The older build shares the watchlist across the installation. The receiver requires a single unrestricted primary profile and checks the profile and membership again after confirmation. A matching ID already present locally or in the aggregate cache is left alone. The receiver appends to the local list and verifies storage without invoking the normal toggle, storage eviction, cloud sync or diary logging. Separate manual sync operations in Harbor may later include local titles.
- TasteLog receives no acknowledgement. Check Harbor before retrying. Different identifiers for the same work can still represent duplicates. The companion makes no cross-device concurrency guarantee. Local storage does not guarantee offline use. Harbor can resolve IDs through its own catalog providers and replace a submitted label with the returned catalog title. Verify the ID before confirming. The title and ID can appear in local browser history, OS handlers or server logs. Never send notes, tokens or private links.

Both directions require a single unrestricted primary profile. If the profile changes during confirmation, start a fresh review from the intended profile. If Harbor cannot confirm the active profile and membership after an add, check the local watchlist before trying again. An uncertain result can mean the entry was saved. Neither side retries automatically.

## Test without installing Harbor

Run these checks from TasteLog after installing its development dependencies.

```powershell
node --import=./scripts/typescript-test-register.mjs --test tests/harbor.test.ts
```

The test runs the companion and the watchlist additions from both patch files using fictional profiles, local storage in memory and simulated system dialogs. It checks cancel, duplicate delivery, a profile switch during confirmation or storage, quota errors, and browser destinations for movies, TV and anime. It leaves app registrations and installed profiles alone. The real Harbor API, operating system launch behavior and native browser prompt still need a separate check in an isolated build.

## Reproduce in an isolated checkout

For IMDb links, a Harbor movie stays in Movies even when marked as anime. This preserves the movie identifier and destination on the return trip. An anime series opens in Anime. When updating an already patched test checkout, refresh both `harbor-link.ts` and `tastelog.ts` together and rebuild.

Use [community.patch](community.patch) for [Harbor Community v1.0.3-beta](https://github.com/HarborCommunity/Harbor/tree/431c447977f8bc422d49ede47ad9b2681edb1649). Use [harbor.patch](harbor.patch) only for the original 0.9.21 source at `1f722a19ae88a2a2197ffa8fae405d586e864cd2`. The [MIT notice](LICENSE.harbor) covers Harbor source excerpts. Use a disposable copy with LF line endings. Keep installed applications and personal profiles separate. Review the selected patch before applying it. From the root of that clean Harbor copy with TasteLog in a sibling directory named Tastelog, run the following PowerShell commands.

```powershell
$kit = '../Tastelog/companion/harbor'
$patch = switch (git rev-parse HEAD) {
  '431c447977f8bc422d49ede47ad9b2681edb1649' { 'community.patch' }
  '1f722a19ae88a2a2197ffa8fae405d586e864cd2' { 'harbor.patch' }
  default { throw 'Unreviewed Harbor revision' }
}
git apply --check "$kit/$patch"
if ($LASTEXITCODE) { throw 'Incompatible Harbor checkout' }
git apply "$kit/$patch"
if ($LASTEXITCODE) { throw 'Harbor patch failed' }
Copy-Item ../Tastelog/lib/library/harbor-link.ts, "$kit/tastelog.ts" -Destination src/lib
pnpm install --frozen-lockfile --ignore-scripts
pnpm run check src/lib/harbor-link.ts src/lib/tastelog.ts src/lib/deep-link.ts src/lib/watchlist.ts src/views/detail.tsx
pnpm run typecheck
pnpm run test
node "$kit/verify.mjs"
$env:VITE_TASTELOG_ORIGIN = 'http://localhost:46671'
pnpm run build
```

Use the actual local trial port or an explicitly trusted HTTPS origin with no path, trailing slash or credentials. Omit the variable to hide the outbound button. The browser build does not install a native handler. The [rehearsal](verify.mjs) runs reviewed source with synthetic storage and simulated native dialogs. It checks cancellation, repeated delivery, malformed data, quota errors, profile restrictions and outbound navigation. Never run it on untrusted code.

## Harbor Community 1.0.3 verification

An isolated Windows build of tag `v1.0.3-beta` ran under a separate application identifier and WebView2 profile. The test enabled context review and disabled game integration, clipboard permissions, external catalog access and OS registration. The first hidden launch showed a blank WebView. The successful runs used GPU acceleration and browser extensions disabled in the test process.

- Verified the fork's direct movie detail link and three confirmed local adds. Cancel, duplicate delivery and an unexpected request parameter did not add a second entry.
- Verified the native watchlist after restarting. Low Tide, Night Platform and Paper Skies remained present, with one movie and two series.
- Used the native Quick Add button for all three entries. The test redirected Tauri’s opener to a dedicated local browser. TasteLog displayed the expected identifier, category and title without changing the library revision.
- The native executable received the same URLs as command-line arguments. No test build claimed a Windows protocol. The external browser prompt, personal installation and live accounts remain untested. A normal installation can update existing link associations. Do not install over a personal copy to run this rehearsal.

## Native verification of the original 0.9.21 build

The isolated Windows test build used the actual Tauri application and WebView2. It used a unique application ID, a disposable data directory, an unrestricted guest profile and no connected accounts. Automatic registration was disabled for the test build to protect existing Windows link associations. Pass the complete URL as the only argument to that build to exercise the native deep-link handler. Never use the stock Harbor executable for these checks.

The test covered cold launch, cancel, confirmation, repeat delivery, an unexpected parameter and the native watchlist. After restart, My Library still showed one movie and two series. Resending the anime ID returned the existing-entry message. The reverse test routed Tauri’s opener to an isolated local browser with a synthetic owner session instead of the default browser. For each movie, TV and anime sample, the browser verified the prefilled title, category and catalog ID and checked that the library revision did not change. The three fictional entries used these requests.

```text
tastelog-harbor://watchlist/v1?type=movie&id=tt1234567&name=Low+Tide
tastelog-harbor://watchlist/v1?type=series&id=tmdb%3Atv%3A321&name=Night+Platform
tastelog-harbor://watchlist/v1?type=series&id=mal%3A44&name=Paper+Skies
```

During the first pass, Harbor resolved the fictional movie’s example ID to a real catalog label. Its native HTTP client can bypass proxy settings. The movie retest used a synthetic metadata response and disabled the native HTTP fallback in the disposable build. No live account or remote watchlist was connected. These initial results cover the patched 0.9.21 source. Windows registration and a real browser's external-app prompt remain separate checks. The regular Harbor Windows startup registers its configured schemes. Do not install a test build over a personal installation or run a normal build alongside it without accounting for shared storage and link associations.

For a later installed test use an isolated account, no connected services and fictional titles. Verify cold and warm launches, decline before accepting, repeat the same ID, restart the test copy and check for one persisted entry. Verify no add-on prompt, remote write or TasteLog diary event. Test the reverse direction including cancel, review, private save and duplicate detection. Leave the integration off if any check fails. Discard the isolated build to roll back. No TasteLog database migration is required.
