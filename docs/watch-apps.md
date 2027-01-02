# Use TasteLog with Harbor or Stremio

## Try one title

1. In Harbor or Stremio, copy a movie or series detail link. In Stremio Web, copy the address of the title page.
2. Open **Add title** in your own TasteLog library. Paste into the empty title field or choose **Quick Add from a link**. On Android, you can also use **Share → TasteLog Native** with a single link.
3. Check the title and category. For an IMDb series, choose Anime if appropriate. If your server has TMDB, use **Find title with TMDB** for a movie or TV show. Otherwise enter the name yourself.
4. On the web choose **Continue**, then review the status and save. Check the episode carefully before logging it. Android shows episode information for reference only. Confirming a new title there saves it privately.

With a previous match, open the existing record. For an unfamiliar link, search by title. Share only the detail page. A stream, login or playback address can contain private information.

## Open a saved title

In the web workspace, go to **Settings → Integrations → Optional integrations**. Choose **Harbor Community**, **Stremio** or **Stremio Web** once for movies, TV shows and anime. Use **Choose by category** only if you want different apps. Older installations that registered the two-slash Stremio protocol can use **Legacy Stremio handler**. On native Android use **Settings → Open movies, TV and anime in**.

Open a saved title and choose **Open in**. The selected app receives a catalog ID. Some IDs need additional metadata providers. If a title does not open, search for it in the destination app. Add it to the watchlist there. Set the preference back to **TasteLog only** at any time.

## Optional Quick Add shortcut

If your own TasteLog server is reachable from the other app, open **Quick Add inside your app** in web settings. Choose **Install in Stremio** on an HTTPS installation or copy the add-on link into a compatible app’s add-on manager. Confirm the address before installing. In clients that show external sources, select **TasteLog** on a movie or episode. It opens a browser review. Sign in to your own installation if asked.

The shortcut needs no account token or modified build. Installing an add-on may sync the server address to your client account. Clients can request title and episode IDs as you browse, even before selecting the shortcut. Server and proxy access logs may retain those requests. To stop them, remove the add-on in the client. Changing the Open in preference only changes outbound links.

The separate [Harbor companion](../companion/harbor/README.md) is for a **confirmed local watchlist add** on a patched build. Standard clients keep the final watchlist action inside the destination app. No playback, watch history, remote watchlist or progress sync is performed.

## For the host

Use the configured HTTPS `SITE_URL` with no subpath. Keep the private server reachable only by intended devices. A localhost address points to the device opening it. Each friend needs their own owner installation to keep a separate library. Never share an owner login or private backup.

The [Stremio add-on protocol](https://github.com/Stremio/stremio-addon-sdk/blob/master/docs/protocol.md) endpoints serve a public manifest at `/stremio/manifest.json` and a stateless browser action at `/stremio/stream/{movie|series}/{videoId}.json`. The response uses [externalUrl](https://github.com/Stremio/stremio-addon-sdk/blob/master/docs/api/responses/stream.md) and contains no streams for unsupported IDs. Neither endpoint reads the library, cookies or provider accounts. Keep the add-on separate from authenticated APIs. Only these add-on responses use wildcard CORS.

Supported inputs include IMDb, TMDB movie and TV, and MyAnimeList anime IDs. Season and episode pairs must both be positive integers. The web client supports [Stremio app links](https://github.com/Stremio/stremio-addon-sdk/blob/master/docs/deep-links.md), Stremio Web and [Harbor Community links](https://github.com/HarborCommunity/Harbor/blob/431c447977f8bc422d49ede47ad9b2681edb1649/src/lib/deep-link.ts). The pinned [Harbor picker](https://github.com/HarborCommunity/Harbor/blob/431c447977f8bc422d49ede47ad9b2681edb1649/src/views/play-picker/use-pick-handler.ts#L528) supports opening an external browser action. Verify installation, source visibility and operating-system link handling on each supported client before release.
