# TasteLog on a phone

Choose the installable web app below or build the [Android client](../android/README.md). Both use the same library and require a connection for writes. The Android client has a separate session and can receive catalog links through Android Share.

Phase 35 adds an installable web app for the owner workspace. Use the same TasteLog address, sign-in and library you use on desktop. No database migration, provider account or public profile is needed for the phone layout.

## Choose your home screen

Open **Settings → Appearance → Overview layout**, select a layout and tap **Save workspace**. The workspace choice applies to your owner account across devices. Your **Profile** settings control what you publish separately. Existing layout and accent choices stay in place. New libraries use Bookshelf and Monochrome.

- **Bookshelf** opens with up to five covers. Defining favorites come first, followed by a fallback to favorites or saved titles. Tap a cover to open its title. In the default section order, tap the title and collection counts for Library activity.
- **Spotlight** features a large monochrome cover. Swipe horizontally, tap a neighboring cover or use the arrow keys to switch picks. Tap the center cover for the title page. The main button shows the next available action.
- **Journal** opens on the most recent dated entry. Dots mark days with entries. Tap a day or swipe the week. **Today** jumps back to the current day. Reviews marked as spoilers stay hidden. **Full diary** includes older and undated entries. A library without dated entries can still show recent activity.

Tap **TasteLog** on Home for insights, profile details, goals and the visitor preview. The shuffle button picks from your planned titles. Tap the avatar for Settings. The bottom bar opens Home, Library, Quick Add, Diary and Lists.

## Browse and update progress

Use **Library** to switch among All, In progress and Up next. Tap the category heading to switch collections. Counts include every saved status across enabled collections. **Favorites** opens your saved favorites, even when a filter is active. Removed titles and hidden categories stay out of the picker.

**Filters** includes the other statuses, sorting, Cover grid and Reading list. By default, the mixed collection shows three covers per row on a 390 px touch screen and two on a 320 px screen. Press and hold a cover to reach its actions or tap it to open the title.

In Continue, the check mark advances a series by one episode. For a book, use **+1** for a quick step or the pencil for a specific position. The editor follows the edition's unit, including percentages and elapsed seconds. An optional note appends to your private notes. A private book's rating can be changed here. Use **Quick edit** for a published rating.

Reading progress keeps existing quotes, status, diary and publication choices. You can undo a confirmed update from the confirmation message.

## Quick Add, Diary and Lists

Tap **+** to find a saved title by name, alias, artist or author. With saved titles in enabled collections, Quick Add opens on **Keep going**, **Up next** and recent titles when available. Opening it from a specific collection starts there. Choose **All categories** to search across collections.

- Typing searches your library locally. Pick a category and tap **Search catalog** for a connected catalog. Books and Music have their own lookup controls in the entry form. The link button opens a separate catalog link preview.
- Tap **Add manually** to carry a search into a new title. Empty libraries keep the first-title form.
- Pick an active series to review the next episode, a game to enter a session length, or a book to update your position. The 15, 30 and 60 minute buttons fill the time field. You can still type an exact duration. Each update needs your confirmation.
- For a finished book, choose **Log a read** on the reading sheet. Save or revert any draft progress first. Review the date and visibility before saving the diary entry.

**Diary** shows entries first. Expand **Search and filter**, **Calendar** or **Memories** as needed. Calendar dots follow your search and category across all matching dates. Tap a day to filter, then use **Clear diary filters** to return. Open the options beside an entry to edit it or log it again. Spoiler reviews stay collapsed. **Lists** shows up to three covers per list. The plus button in the Lists header creates a list.

## Phone display

Open **Settings → Appearance → Phone display** to try black-and-white covers, hide tab labels or enlarge the cover grid. The switches apply immediately in this browser. They leave your profile, original artwork and desktop layout unchanged. **Reset phone display** restores these three switches. If browser storage is blocked, the changes last until reload.

## Install

Use a production build on HTTPS. A loopback address works for local testing on the same computer. A phone's localhost points to the phone itself. See [MDN's installability guide](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Making_PWAs_installable).

1. Sign in at `/admin/library` and go to **Settings → Appearance → Install TasteLog**.
2. Use **Install on this device** when the browser offers the prompt. You can also check the browser menu for **Install app** or **Add to Home Screen**.
3. On iPhone, open the page in Safari. Choose **Share → Add to Home Screen**, turn on **Open as Web App** and tap **Add**. See [Apple's Home Screen instructions](https://support.apple.com/guide/iphone/turn-a-website-into-an-app-iph42ab2f3a7/ios).

On browsers that show app shortcuts, long-press the installed icon for My collection, Diary and Up next. Device support for shortcuts and the [share target](companion-review.md) varies.

## When the connection drops

- Keep an already open tab available to browse loaded titles and filter the collection. Some artwork and details may require a connection.
- One quick progress action can wait in memory. **Save progress** requires a connection and explicit confirmation. **Discard** removes the pending action. Reconnecting sends no queued write. If the library changed elsewhere, review it before logging again.
- Keep an open form on screen to retry a failed save. Closing, refreshing, signing out or the operating system discarding the tab can lose unsaved input. Check the confirmation before leaving.
- A fresh offline launch opens a generic retry screen. Reconnect and tap **Try again**. There is no offline sign-in or persistent private library copy.

## Implementation and verification

The production worker at `/admin/tastelog-sw.js` has the [registration scope](https://developer.mozilla.org/en-US/docs/Web/API/ServiceWorkerContainer/register) `/admin/library`. It handles only same-origin GET navigations to that exact path. It passes HTTP responses through and provides a static, anonymous response only on network failure. It writes nothing to Cache Storage. Password reset, API calls, share submissions, public pages and integrations keep their own request handling.

The server uses a phone hint for the first layout. The actual viewport controls the layout after loading. Narrow screens use the existing 760 px breakpoint. Private reading progress uses the existing revision and undo mechanism. It changes no stored document format.

Run the following from a clean checkout with synthetic fixtures and the Playwright browsers installed. Run the suites separately because they share a Next build directory.

```sh
npm ci
npm run build:library-css
npm test
npm run test:library:engines
npm run test:library:pwa
```

The engine checks use loopback ports 47311–47312. The production PWA check uses 47431–47432, tests the browser's installation criteria, decodes all icons, checks offline relaunch and drives touch gestures. It simulates the optional install prompt and never installs software. Use `npm run beta:local -- --samples` for a separate [fictional library](private-beta.md#explore-a-populated-library).

Before a public release, check real iPhone and Android installations, VoiceOver and TalkBack, safe areas, keyboard behavior, system sharing, relaunch after an upgrade, and recovery after the operating system suspends a tab. These require device verification.
