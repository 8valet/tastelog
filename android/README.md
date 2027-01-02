# TasteLog for Android

For the Kotlin and Jetpack Compose client, see [TasteLog Native](native/README.md). Its separate application ID lets you try the offline demo alongside this client.

## Original Android client

This optional Android client opens a single owner's existing TasteLog server in Android System WebView. It has its own server selection, shared-link review, document picker, backup downloads and device navigation. The server provides the library, accounts, catalog integrations and mobile layouts. The app requires a connection to save. It does not install a server on the phone or keep a full offline library.

## Connect a phone

1. Use an installation you control with a trusted HTTPS certificate. Test sign-in in a browser first. Configure the [public origin and proxy](../docs/deployment.md#node-hosting) on the server.
2. Open **TasteLog**. Enter just the HTTPS origin, such as `https://shelf.example`. Enter a non-default port if needed. Omit the library path, credentials and query string. Check the address before signing in.
3. Tap **Open library**. Check the HTTPS address before choosing **Trust and open**. The web client needs JavaScript for sign-in and editing. Your approval applies to that server and port only. Existing installations will ask once after updating. Forgetting the server clears the approval. Sign in with your owner account. Android 17 and later may need local network access for a server on your home network. If a connection fails, the app offers an optional permission request. Check the certificate before retrying.
4. Open a title and confirm a progress change. Refresh the desktop library to see it. Changes use the same owner account across devices.
5. Use Android Back through the browsing history to return to server selection. Sign out before switching accounts. **Forget this server** clears local preferences for the server, cookies and web storage. It does not delete anything on the server or revoke sessions on other devices.

Your phone's localhost belongs to the phone. A desktop development server or the separate, certificate-specific USB trial does not supply a usable address to this client. Keep USB trials separate. No device, account, certificate, server URL or signing material is bundled with the source.

## Share or export

- Share a direct TMDB, MyAnimeList, MusicBrainz or Open Library detail URL as plain text. Review the destination in TasteLog before opening Quick Add. Check the proposed match and save explicitly. Unsupported links, pasted credentials, query strings and multi-link messages are rejected.
- Harbor and Stremio detail links prompt before leaving the library. The [watchlist companion](../companion/harbor/README.md) still needs a compatible handler. Check the target app before retrying. Consent on the phone does not confirm that a title was added.
- Under **Settings → Data and backups**, use the Android document picker to review a backup or save the complete JSON file or collection CSV. Store exports privately. JSON restores replace the library. Check counts and keep publication off for a private restoration. Other downloads can use the desktop library.

## Build from source

The local build uses Gradle 9.9.3, the Android Gradle plugin specified in [app/build.gradle](app/build.gradle), JDK 25, Android SDK Platform 37.1 and Build Tools 37.0.0. Use an installed Gradle executable and set `ANDROID_HOME` to your SDK directory. The minimum device API is 26. Android System WebView must be enabled and up to date.

From the repository root run

```sh
gradle -p android :app:assembleLocal :app:testDebugUnitTest :app:lintLocal
```

The output is `android/app/build/outputs/apk/local/app-local.apk`. The local variant disables app debugging and uses the local SDK debug signing key for sideloading. Use it only for personal evaluation. It is separate from any USB trial package. Keep all keys and APKs out of Git. Distribution signing, store review and publication are separate decisions.

## Verify on a disposable emulator

Use a fresh Android emulator without accounts or stored server settings. Select only its serial with `adb -s`. Replace `emulator-5554` with the correct disposable device. The startup check submits no credentials or data. It verifies that a shared link waits for review and a cleartext server address is rejected.

```sh
gradle -p android :app:assembleDebug :app:assembleDebugAndroidTest :app:testDebugUnitTest
adb -s emulator-5554 install android/app/build/outputs/apk/debug/app-debug.apk
adb -s emulator-5554 install android/app/build/outputs/apk/androidTest/debug/app-debug-androidTest.apk
adb -s emulator-5554 shell am instrument -w app.tastelog.client.test/app.tastelog.client.StartupCheck
```

Look for `startup=PASS`. On a disposable HTTPS installation, separately exercise sign-in, the document picker, screen rotation, TalkBack, Android Back, network loss, shared-link confirmation and a backup round trip before considering distribution.

Implementation references include Android's [WebView guidance](https://developer.android.com/develop/ui/views/layout/webapps/webview), [URI validation](https://developer.android.com/privacy-and-security/risks/unsafe-uri-loading), [backup exclusions](https://developer.android.com/identity/data/autobackup) and [local network permission](https://developer.android.com/privacy-and-security/local-network-permission).
