# TasteLog private beta

The owner tries the first session. No invitations have been sent. Each trial has one owner and a disposable local database. Use a fresh browser profile or private window. Use fictional records only. Do not enter personal account details, listening history or exports from your own library.

## Try it over seven days

Use the walkthrough in an empty local trial. Open **Try it over seven days** to jump to the first unanswered task for each day. The first day covers finding a title, logging and privacy. The next days cover imports, reminders, connections, personalization, corrections, rediscovery and recovery.

Choose **Download review** at the end of each day. Use **Resume a saved review** on an empty form to load the latest fourteen-task JSON review. A review contains structured answers only. It cannot restore a library. Keep the local process running if you want to continue with the same sample records. Otherwise restart the trial with fresh samples. Keep backups separate from feedback files.

A stop signal still pauses the form when you resume. Investigate it privately before continuing. For the final summary, count only the last report per participant session. Keep synthetic automation results separate from human trials.

## Run your first session

In a separate clean checkout of this candidate, use Node.js 24 and npm. No Supabase project, Docker engine, catalog key or Steam account is needed. Leave existing installations, configuration files and previews in place. If the launcher detects an environment file, use a new checkout.

```sh
npm ci
npm run beta:local
```

The app, simulated database and guide use loopback ports 46671, 46672 and 46673. If those ports are busy, set `TASTELOG_TRIAL_PORT` to the first of three free consecutive ports between 1024 and 65535 before starting the trial. For concurrent trials use separate clean checkouts and browser profiles. The disposable trial includes its port in the session cookie name to avoid replacing another local sign-in. Browsers still send cookies across ports on localhost.

Wait for the local guide address. For the default ports, open [the trial guide](http://127.0.0.1:46673/) and follow **Open test library**. For custom ports, use the guide URL printed by the launcher. Keep the guide open while testing. It supplies a fictional login and files. Use the exact app address in the guide so sign-in and write requests come from the expected origin. Run browser tests separately because they share the test build directory.

Keep all three ports local. Never forward them, tunnel the service or deploy its mock authentication. Other people need their own copy. A physical phone cannot connect to a desktop’s loopback address.

| Task | What to observe |
| --- | --- |
| Start a library | Does choosing seven categories and adding the sample library make sense? Note the time to first save. |
| Find a title | Can you open Winter Orchard, reload and return using a second route? |
| Edit and log | A rating edit leaves Diary unchanged. Logging an episode and choosing Undo restores the previous progress. |
| Check privacy | Seven private samples should produce zero visible titles in the visitor preview. |
| Optional tasks | Review repeated film dates, anime progress, a Saudi release reminder, a simulated Octo listener change and a backup without applying a restore. |

Try the three core tasks before revealing hints. Mark **Needed help** if the hint was necessary. If onboarding fails, mark the first task **Blocked** and select **Could not save**. Record a stop signal immediately for a privacy incident, lost data or an unexpected external action. Pause all trials until the issue is understood and fixed.

Choose **Download review** to keep the small `tastelog-beta-review.json` file. Closing the tab loses unexported answers. The form stores no name, title, note, screenshot, library document or credentials in the review. Check it before sharing. The complete backup is a different file and must stay private.

Press Ctrl+C in the launch terminal to discard the database. Close the private window to discard browser preferences. Downloaded files remain on your device. **Clear answers** affects only the form.

## Explore a populated library

To explore an established collection, run `npm run beta:local -- --samples` after `npm ci` in a clean checkout. Open the collection URL printed by the launcher. Use `owner@library.test` and `library-test-password`. This mode starts the app and the simulated database without the first-run questionnaire. Keep it separate from timed onboarding sessions.

The trial contains 44 fictional titles across all seven categories, seven diary entries, favorites and a private list. Try these checks.

1. Choose **Movies** and **Watched**. Search for **Lower Tide**. Use **Show all statuses** to find the saved film without retyping your search.
2. Open **The coast at night** in Lists. Apply a filter, then reset it. The list should stay selected.
3. Open **Preview as visitor** from the overview. None of the private sample titles should appear.

Stop the trial with Ctrl+C. A new run starts from the original samples. The default trial and new installations still start empty.

## Try the refinement tasks

The additional tasks are optional. Keep fictional data in the library and use only test images that you can share. The trial guide offers a structured result for each task. A prefilled demonstration can skip onboarding and choose **Unsure** for the first save.

| Task | Where to try it | Expected result |
| --- | --- | --- |
| Arrange Home | Settings → Library | Drag handles and arrow buttons change the preview. Save workspace persists the order. Empty sections stay hidden. |
| Personalize a profile | Settings → Profile | Save a fictional name, tagline and banner privately. Download the card and check visitor preview. Draft data should be absent. |
| Change artwork | Title page → Customize artwork | Compare illustrations, a replacement cover and a wide backdrop. Reload and check the original in visitor preview for an already shared test record. |
| Map and undo a collection | Settings → Data and backups | Download the custom shelf CSV. Map Film to Title and Stars to Rating out of ten. Expect 30 ready and one blocked. Save, reload and undo before editing. |
| Rediscover a title | Overview → Today in your library | Check a daily pick. Expand Match my mood and time to try Finish something. |
| Check a taste card | My insights → Preview your taste card | Verify the downloaded image has category counts without titles, notes or reviews. |
| Undo a batch | Collection → Edit multiple titles | Select private titles on this page. On phones the control follows the results. Change status and choose Undo. Check that all previous statuses return. |

On the home screen try swiping Spotlight. In Search, use Ctrl or Command + K, open a result, reopen Search and clear history. Recent searches are kept in memory and reset on reload. Alt + N opens Quick Add. Alt + Z is active while an undo action is available outside text fields and dialogs.

## Review feedback privately

Give each completed session a distinct local filename. Keep one report per session in an ignored folder such as `work/reviews/`. Run the following command with the actual file paths.

```sh
npm run beta:report -- work/reviews/first.json work/reviews/second.json
```

The followUp list shows stop signals first, then tasks people could not finish and those needing help. Its attempted count excludes unanswered, skipped and unavailable tasks. The summary counts reports, core completions with or without help, rough first-save times, requested improvements and outcomes per task. It accepts fourteen-task reviews and earlier eleven- and seven-task reviews and labels missing timing as unrecorded. It counts the files supplied, without identifying people or deduplicating repeated downloads. It never uploads responses or changes the library.

Read `coreOutcomes` first. Each report contributes once, using the first three tasks. A stop signal takes precedence over a blocker, then an incomplete trial, then assisted or unaided completion. The existing `coreCompleted` total includes both kinds of completion. A stop signal on an optional task still pauses testing even if the core tasks succeeded.

For a first-time owner session, start empty and time the first private save before giving hints. Observe whether the person can edit that title and tell what a visitor can see. Record assistance even if they eventually finish. Keep a keyboard-only session, a screen reader session and physical phone sessions separate. Use the [release checklist](release-readiness.md#remaining-checks) to track evidence outside this form.

- Exit 0 means the files were readable and contained no stop signal. Review **Blocked** and **Needed help** counts manually.
- Exit 1 means the input was missing or invalid. No partial summary is produced. Ask for the downloaded review only.
- Exit 2 means at least one tester flagged an incident. Pause invitations, reproduce it with synthetic data and add a regression test before resuming.

Keep raw reports private and discard them after triage. Record issues using the affected task, expected behavior, observed behavior, device class and a minimal fictional example. Recheck fixes with the same input. A passing automated rehearsal contributes no tester responses.

## Owner invitation draft

Use this only after the owner trial, with consenting testers who have access to an approved private checkout. Send it yourself, with the agreed access and private feedback channel. Localhost links on your computer will not give another person access.

> I’m trying a private build of TasteLog, a personal media library. Would you spend about ten minutes finding a film, rating it and checking what visitors can see? You’ll use fictional titles in a temporary library on your own computer. The extra tasks are optional. You can stop at any time. If you want to share feedback, send me only the small review JSON after checking it. Please keep backups and account details private. If anything private appears publicly or data disappears, stop and tell me privately.

## Device trial record

Use a private copy for each build. Record the commit, browser and outcome. Omit names, credentials and personal data. Skipped checks stay open.

| Session | What to observe | Outcome |
| --- | --- | --- |
| Physical iPhone, Safari | Toggle categories quickly, add a title with the keyboard open and rotate. Check that the dock leaves Save reachable. | Pending |
| Physical Android phone, Chrome | Add a game, open Quick edit, dismiss it with Back and verify its status and privacy after reload. | Pending |
| Desktop keyboard and zoom | At 200% zoom, use Tab and Shift+Tab to reach the picker, edit a title and return with Escape. Check focus and clipping. | Pending |
| Screen reader | Confirm selected categories, status, privacy, error announcements and heading order in the empty diary and lists. | Pending |
| Separate visitor session | Verify an empty library, publish one fictional title, open its link, revoke it and reload both the collection and link. No private note should appear. | Pending |

Record a fictional reproduction for each blocked task. Retest it after the fix and retain the original outcome in the summary.

## Still to verify

The local trial covers the interface and simulated services. Complete the [pre-beta checks](release-readiness.md#remaining-checks) for physical devices, screen readers and a disposable hosted Supabase project before expanding the trial. A hosted rehearsal requires separate approval and synthetic accounts. Real provider sync, public signups, invitations, publication and deployment are outside this local session.
