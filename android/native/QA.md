# TasteLog Native local verification

Use a disposable app profile, a synthetic single-owner server and mocked providers. The local build uses the developer's debug certificate with debugging disabled. It is intended for private testing.

## Automated checks

Run the build and instrumented suite in [README](README.md). The release checklist also includes these Gradle tasks from the repository root.

```sh
gradle -p android :app:assembleLocal :app:testDebugUnitTest :native:assembleLocal :native:lintLocal :native:testDebugUnitTest
```

- Check native test results under `android/native/build/test-results/testDebugUnitTest`. Check the wrapper results separately. Confirm zero errors in `android/native/build/reports/lint-results-local.xml` and review warnings.
- Require the Android test runner’s final success line. A successful shell exit alone does not prove the instrumentation suite passed.
- Compare the certificate printed by `apksigner verify --print-certs` for the previous private APK and the new local APK. Check the application ID, debug flag and version code with `aapt2 dump badging`.
- For performance checks, the offline recovery fixture writes, reopens and projects 1,292 generated works and two pending changes. Read the `TasteLogPerf` log tag on the disposable emulator. Measurements include Keystore and SQLite overhead. Report observed timings with the device and build type.
- Test that a disconnected private save survives reopening and that reconnecting after a lost receipt creates exactly one record. A conflicting change must pause before posting. Confirm that discarding requires approval and a successful server read. Check that sign-out removes the encrypted copy.
- Check the locked widget action, mismatched origins, tamper rejection, rollback of an interrupted write, oversized artwork, denied hosts and missing covers.

## Isolated device tests

Use a separate package for physical test devices, only with the device owner's consent. The optional Gradle flag affects the debug app and its instrumentation runner. The production and local variants retain their normal application ID. Never run instrumentation on a signed-in installation.

```sh
gradle -p android -PisolatedNativeQA :native:assembleDebug :native:assembleDebugAndroidTest
```

Check both APK manifests first. They must identify `app.tastelog.mobile.testbed` and `app.tastelog.mobile.testbed.test`. Verify these packages are absent on the intended test profile. Use the explicit device serial and user ID throughout. Install only these two fresh packages. Verify the runner targets the testbed with `pm list instrumentation`. Use the synthetic fixtures and **Explore demo** only.

Use the testbed's notification permission only after the device owner opts in. The delivery test waits up to 135 seconds for an actual scheduled reminder and checks cancellation. The app-lock test needs the device owner to authenticate in Android. Leave the app and reopen it to check that it locks again. Keep the signed-in app's preferences unchanged. Afterward, verify APK identity again and remove only the two test packages you installed.

## Measuring phone performance

Use the same display settings and library for both builds. Record deltas of Android's total and missed frame counters without resetting device-wide counters. Begin on Bookshelf. Repeat Library → Diary → Lists → Home three times, measuring every switch. Measure three identical upward scrolls from the top of All titles separately. Distinguish the first run after installation from subsequent runs. Report counts as well as percentages. A single run includes device scheduling and image-cache variability.

### Cover grid comparison

Use a dense, synthetic collection with a mix of posters, missing covers, albums and half-star ratings. Measure the first three upward swipes separately. With the grid warm, repeat four passes of three swipes, returning to the search field before every pass. Exclude the return gesture and tab changes from the scroll measurements. Keep the swipe distance, duration and pauses identical between builds.

Read `dumpsys gfxinfo app.tastelog.mobile framestats` after each swipe to avoid rolling past Android's frame history. Deduplicate by frame ID. Pair the missed and total frame deltas with the median, 95th and 99th percentile of `FrameCompleted - IntendedVsync` in milliseconds. Use the device's own deadlines for missed frames because the refresh rate can vary.

For swipe starts, compare the first rendered frame after touch and the first five frames per gesture separately. Record the deadline, time to command submission and time to completion relative to intended vsync. A touch can redraw before the first movement. Check the gap to the next frame and compare absolute misses over the whole gesture as well. Discard runs if the frame history rolled over or another screen opened.

On a disposable emulator, run `CoverGridScrollTest`, `TabGestureTest` and `GridArtworkTest`. Drag from a cover and cancel a second touch. Neither should open details or edit the title. Long-press that same cover to confirm quick edit still works. Verify that filters stay visible during a fling, search returns at the top, Jump to letter keeps its target below the pinned filters and a half-star rating and title still open the correct record. The generated JPEG fixture checks both crop and recycling without a network connection.

Start a vertical swipe on a pinned filter. The covers should scroll and the selection should remain unchanged. Then tap a different filter and check that the underlying title stays closed. With enlarged text, check the A–Z indicator against the first visible title after a jump.

Run `ArtworkPerformanceTest` with `GridArtworkTest`. Request a square and a portrait from one inline JPEG and confirm that both crops and the original remain separately cached. Check the outer pixels against the library background and the center against the source stripe. Repeat with a replacement image to catch stale tiles.

### Isolated scroll benchmark

Build with `gradle -p android :native:assembleBenchmark :native:assembleLocal :app:assembleLocal` and run `node scripts/verify-android.mjs` from the repository root with JDK 21 and `ANDROID_HOME`. The verifier checks the signatures, launchers, package names and permissions. The benchmark is the optimized variant with its own package, synthetic grid and no Internet permission. It has no account, share target or server configuration.

Use a disposable device profile or obtain device-owner consent. Confirm that `app.tastelog.mobile.benchmark` is absent. Install only `android/native/build/outputs/apk/benchmark/native-benchmark.apk` on that profile and open **TasteLog Test**. Leave it in portrait on the 1,300-title grid. Use a recent Android build with frame timeline IDs. With Python 3 and adb available, run the following (substitute the verified serial).

```sh
python android/native/tools/grid_frames.py --serial SERIAL --rounds 4
```

The optional `--trace` flag needs the Python perfetto module (tested with 0.60.0) and the local trace processor. On first use Perfetto can fetch its executable. Only enable this with explicit consent for system frame timings, which can include other windows' names. The script streams one 6.5-second capture into memory, queries the benchmark process and prints aggregates. It saves no raw trace. Remove only the test package you installed.

Use the display intervals to assess cadence. The 12.5 ms threshold represents 1.5 refresh periods at 120 Hz. Use the actual device cadence for other refresh rates. Compare the first-frame completion cost separately. Fewer gaps after the first frame can coincide with a slower first draw. The measurements cannot establish how long a user waited for first visible motion.

### Optimized APK

The local variant runs R8 and includes an Android Runtime baseline profile for the cover grid. Check that the APK contains `assets/dexopt/baseline.prof` and that the expanded local profile includes the collection and artwork paths. Leave device compilation and refresh-rate settings unchanged for comparisons. Keep the matching R8 mapping from `android/native/build/outputs/mapping/local/` with the private build for diagnosing stack traces.

After instrumentation, install the actual local candidate on the disposable emulator. Verify a launch into Explore demo, the cover grid, scrolling and title navigation. Instrumentation runs against the debug variant and cannot establish that the optimized package launches.

## Local build 3 observations

The private APK used the same signing certificate as local builds 1 and 2. An emulator update from build 2 to 3 preserved a four-column preference. Native and wrapper JVM suites passed 55 and 5 tests respectively. All 20 Android tests passed on an Android 14 x86_64 emulator. Lint reported zero errors and ten version update warnings.

The second debug emulator run measured 219 ms to write the synthetic offline fixture, 222 ms to reopen it, 350 ms to reconstruct the screen data and 312 ms to read, retry and write with a simulated server. These are single observations on this host. Physical performance and real network latency remain unmeasured.

Manual checks used the local APK with fictional data at 360 dp, at 320 dp with 130% text, and in a 640 dp-wide landscape viewport. Android registered the widget provider. Enabling the diary reminder scheduled a local alarm and disabling it cancelled that alarm. An emulator without a screen lock explained how to set one up. The lock test confirmed that launching a shortcut while locked left the library hidden.

## Local build 7 observations

The local APK retained its signing identity and had debugging disabled. The native and wrapper JVM suites passed 58 and 5 tests respectively. Lint reported ten dependency update warnings and zero errors. On the Android 14 emulator, 24 tests ran successfully. The runner reported 25 including the reminder test, which skips outside the isolated package. The isolated package verified actual alarm delivery, notification privacy and cancellation separately.

The debug emulator fixture with 1,292 fictional titles and two queued edits took 167 ms to write, 160 ms to reopen, 323 ms to project and 358 ms to retry with simulated responses. Treat these as single observations. Verify the visible tab owns Back when Diary or Lists has an open search field in a retained tab.

## Before distributing a release

1. On a clean Android 8–10 device, verify screen credential setup and cancellation. On Android 11 and later verify biometric success, cancellation, fallback, rotation, lock on background and recovery after process death. Check the app switcher and screenshots with synthetic owner data.
2. Use TalkBack to open a month, navigate dates, reorder with the move buttons and activate every tab. Repeat with enlarged text and reduced motion. Check compact phones, landscape and a large display.
3. Add the widget to a launcher, open each shortcut and test the locked and signed-out states. Verify reminders after denial, grant, revocation, reboot, timezone change and sign-out. Check the lock screen for title or account information.
4. Test an upgrade in a separate synthetic profile. Change a preference before installation, then verify the selection survives the update. Interrupt network access during sync and verify recovery after relaunch. Include revoked sessions and conflicting PC edits.
5. Review Play signing, private data handling, versioning, current dependency advisories and publication approvals separately. Keep the production signing key and personal accounts out of tests.
