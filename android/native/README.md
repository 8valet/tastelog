# TasteLog Native

This is the standalone Kotlin and Jetpack Compose client for a single TasteLog owner. Its app ID is `app.tastelog.mobile`. The launcher label is **TasteLog Native**. The original Android client, its data and its link handlers are separate.

## Try it offline

Select **Explore demo** on the first screen. The demo has 18 fictional titles in seven collections, original illustrations, sample diary entries and lists. Changes stay in memory until you exit the demo or Android ends its process. The demo never connects to an account.

- **Home** opens on Bookshelf. Swipe through Continue to reach other collections. Each card has an action for its media type. For a private series, the next episode action preselects progress tracking. You can still uncheck it before saving. Tap the avatar area’s activity count to open Diary.
- **Settings → Bookshelf sections** controls which shelves appear and in what order. Empty sections hide automatically. The phone remembers the arrangement, column count and optional Spotlight or Journal layout separately from the website.
- **Library** starts with three columns. Choose two, three or four covers per row under **Filters & display**. Filter by status, rating, genre, platform and decade. Sort by date, title, year or rating. While scrolling, use the magnifier to recover search and A–Z to jump to a letter. A jump switches to alphabetical order. A pencil switches the grid into Quick edit mode. Holding one cover also opens Quick edit.
- **+** opens Quick Add in the collection you’re browsing. In All titles or on another tab it uses your last successful category if enabled. Demo and server choices are separate. Try searching for **Night** in the demo catalog or type a title you already own and choose **Log existing**.
- **Title details** use the saved landscape image when available. Demo titles have original illustrations. Open a title to log a private entry, track reading or episodes, review personal history, find related titles, favorite it or add it to a list. Favoriting leaves your rating and private Like alone.
- **Diary** opens a calendar from the date icon or **Insights**. Choose a logged day, month or milestone. Monthly totals include active days, unique titles, categories, diary ratings and logged play time. Search narrows the totals. Milestones use the full visible diary.
- **Lists** lets you create private lists and reorder titles. Open **Edit list → Selected only**, then drag the handle or use the move buttons. Long descriptions expand on request. Adding a title to a public list reveals the title to visitors and needs an explicit public-list confirmation.
- Swipe horizontally between main tabs, or use the bottom navigation. Horizontal shelves scroll independently. Pull down on the signed-in Home screen to refresh.

## Harbor and Stremio

Share a single detail link to TasteLog Native. Review the category and title, or open an existing match. Choose the app for outbound links in Settings. See [watch apps](../../docs/watch-apps.md) for steps and limitations.

## Android controls

**Settings → Privacy and reminders** has two independent options. Both start off.

- **App lock** hides the workspace when the activity loses focus. On Android 11 and later, a strong biometric or device credential authorizes Android Keystore to sign a fresh challenge for each prompt. The app verifies the signature before unlocking. Older supported versions use the system device credential screen. The key that protects local storage remains separate.
- **Daily diary reminder** schedules a generic notification at a chosen local time. Android can delay delivery or block notifications. Sign-out cancels the reminder.
- In Android’s widget picker, add the TasteLog shortcut widget for search, Diary and Quick Add. It contains no library data and follows the app lock. A shortcut never saves a title by itself.

## Quick Add and sharing

Local matches appear while you type. Catalog search happens when you request it. With a connected installation, the app uses its owner-only catalog routes for TMDB, MyAnimeList, IGDB, Open Library and MusicBrainz. Availability depends on that server’s configuration. You can always enter a private title manually in an enabled category. Review the proposed title and status before saving. A recognized provider identity already in the library offers the existing title instead of overwriting its record.

Share one plain title link to **TasteLog Native** from Android. Harbor and Stremio detail links, direct TMDB movie or series, MyAnimeList anime or manga, Open Library edition and MusicBrainz links open a review prompt. An IGDB game slug pre-fills a search. No shared URL is opened, and no title is saved by sharing. Extra text, query strings, unsupported hosts and multiple links are rejected.

## Use a server

Select **Connect to my library** only if you want to access an actual installation. Enter its bare HTTPS origin and owner credentials. The app includes no preset server or account. An existing owner session can reopen the library on launch. A local server may require Android's local network permission. Use **Settings → Sign out** to remove the local session.

**Saving while signed in changes the selected server.** A successful online load creates an encrypted copy on this phone. It opens with a saved owner session. After session expiry, sign in to the same server to recover pending changes. A sign-out or **Forget saved session** removes the local copy and any unsynced edits. Neither action removes the library on the server.

### When the connection drops

Browse the saved copy and save up to 50 private changes. This includes manual additions, private edits, reading progress, diary entries, favorites and list changes. Any edit that affects visitors needs an online save. Catalog lookup and server exports require connectivity. Eligible cover artwork is cached up to 32 MiB or 256 images, with a 2 MiB per-image limit. Missing images use the generated cover design.

- The unlocked app retries on return or reconnection. Each change keeps its original request ID. The server revision and recent receipts prevent replaying a confirmed request. On Android 11 and later, a recent app crash or unresponsive exit pauses automatic startup sync for review.
- For an online conflict in an open editor, choose **Check for changes**. If the record changed, copy the draft before refreshing.
- For queued changes, tap **Review**. **Check and retry** can carry changes forward if their targets are unchanged. Changes to the same item, uncertain receipts or reordered favorite ranks can require manual review. **Export edits** saves private JSON for reference, separate from the full library backup. **Use server copy** requires confirmation and a successful reload. It drops outstanding phone edits and keeps changes already accepted by the server.
- The session, library copy and pending commands use Android Keystore and app-private storage excluded from backup. SQLite commits the encrypted snapshot and queue together. The app never stores a password. Keep user-created exports private.

Use the web client for provider configuration, imports and restore, publication, account administration and external integrations. No data migration is needed to try the demo.

## Build and verify

Use JDK 21, Gradle 9.9.3, Android SDK Platform 37.1 and Build Tools 37.0.0. Set `ANDROID_HOME`. Run from the repository root.

```sh
gradle -p android :native:assembleLocal :native:testDebugUnitTest :native:lintLocal
gradle -p android :native:assembleDebug :native:assembleDebugAndroidTest
```

The local APK is `android/native/build/outputs/apk/local/native-local.apk`. It targets Android 8.0 or later. The local variant has debugging disabled and uses the local debug signing key. It is for private testing. No production signing credential is included.

Run the following only on a new disposable emulator with an empty application profile. Replace `emulator-5554` with the verified emulator serial. Never use a personal installation for instrumentation.

```sh
adb -s emulator-5554 install -r android/native/build/outputs/apk/debug/native-debug.apk
adb -s emulator-5554 install -r android/native/build/outputs/apk/androidTest/debug/native-debug-androidTest.apk
adb -s emulator-5554 shell am instrument -w app.tastelog.mobile.test/androidx.test.runner.AndroidJUnitRunner
```

Tests use synthetic data, a loopback HTTPS fixture and mocked responses. They cover navigation, editing, calendar selection, drag reordering, privacy, session storage, conflicting edits, lost replies, artwork isolation, large encrypted payloads and a 1,292-title library. Use a fresh 360 dp-wide emulator for the compact UI suite. For a physical test device, use the optional [isolated QA package](QA.md#isolated-device-tests) with disposable data. The reminder test runs only in that package, after notification permission is granted.

## Performance checks

The phone prepares visible titles, diary groups and the Bookshelf data off the UI thread. Recently visited tabs reuse their rendered content. The image loader decodes embedded artwork on a background thread, with an in-memory request cache scoped to the signed-in session. Use [Local release checks](QA.md) for the repeatable navigation and scroll measurements.

The cover grid scrolls the search field with the titles and keeps status filters pinned. Static posters are cropped at display size on Coil's transformation worker and cached separately from the original. Animated covers keep their drawable. Each grid reuses up to eleven rating strips and keeps at most 6 MiB of generated fallback backgrounds in memory. Text stays separate so it can follow the phone's font size. These caches never write artwork to shared storage.

Touch feedback is prepared as a cover comes into view. On narrow displays or with enlarged text, the calendar offers full-width buttons for active days. The home actions wrap as needed. In list editing, swipe through the accessible titles and use the move actions to reorder them without dragging.

The [scroll benchmark](QA.md#isolated-scroll-benchmark) uses a separate, offline application ID. Its generated collection never enters the signed-in app.

Search and filters share a layer above the covers. Top padding reserves their space, so scrolling the search field out of view leaves the grid geometry unchanged. Vertical gestures on the bar scroll the grid. The local APK uses R8 optimization and resource shrinking. Its baseline profile includes the grid, filter and image rendering code. Check the packaged APK on a disposable emulator before using it for the phone measurements.
