# Stitch for Android

This is a Kotlin and Jetpack Compose application for Android 9 and newer (API 28+).
The project targets API 37 and uses the app ID `com.barksoft.stitch`.
The Gradle wrapper is pinned with its distribution checksum. Use JDK 21, Android SDK
Platform 37, matching build tools and platform tools. Set `ANDROID_HOME` to the SDK
and `JAVA_HOME` to the JDK, or open `mobile/android` as an Android Studio project.

## Build from the repository root

```sh
mobile/android/gradlew -p mobile/android :app:testDebugUnitTest :app:lintDebug :app:assembleDebug :app:bundleRelease
```

- Install the debug APK at `mobile/android/app/build/outputs/apk/debug/app-debug.apk` on a test emulator.
- The release output is `mobile/android/app/build/outputs/bundle/release/app-release.aab`. It is unsigned. Configure release signing and Play Console access through the release owner before publishing.
- The example screen reads [the public synthetic preview](../fixtures/preview.json) directly from the shared fixtures. The map uses the same first-party vector archive as the site. Routes render locally. No map SDK account is needed.
- The native colours, typography, map style and images come from the [shared design generator](../design/generate.ts). Regenerate from the repository root with `node mobile/design/generate.ts` when the web theme changes.

## Try the app

Use an isolated emulator with its own Android Virtual Device. With the running emulator's serial set in `ANDROID_SERIAL`, run the following from the repository root.

```sh
adb -s "$ANDROID_SERIAL" install -r mobile/android/app/build/outputs/apk/debug/app-debug.apk
adb -s "$ANDROID_SERIAL" shell am start -n com.barksoft.stitch/.MainActivity
```

1. Try the sample ride without connecting. Deselect a part, check the disabled review button, reselect and review the route and unrecorded gap. Edit the sample title and description. The demo cannot upload to Strava.
2. In the footer, open **Merge GPX files on this device**. Select two timed GPX files together, review the gap, then save through Android's document picker. The parser preserves segments, times, coordinates and elevation and discards other metadata. The limits are eight files, 24 MB and 200,000 samples.
3. For private flows the [mobile API](../api.md) must be running on `https://stravastitch.com`. Sign-in uses a system browser and S256 PKCE. The app validates the exact `com.barksoft.stitch://auth/callback` target, state and code. Credentials and the temporary verifier are encrypted with Android Keystore. Android backup and transfer are disabled for these preferences.
4. With an approved test account, check activity search, blocked sport and overlap rows, pagination, recent previews, backup ZIP, photo recovery and GPX or FIT export. Check that both upload boxes are required and that the first Continue only prepares. The athlete alone can remove originals, and the app requires separate confirmation. The app polls while in the foreground and recovers uncertain submissions by status reads. Never use a real athlete's originals to test deletion.
5. Check the footer privacy setting, sign-out and confirmed disconnection. Debug starts with analytics off. Excluded requests set `DNT: 1`. Analytics uses the Stitch allowlist and has no bearer header. No third-party analytics SDK is embedded.

Previews and photos are temporary in-memory data. A process restart requires reopening a recent preview, and photos that have already been deleted from Strava may no longer be available. Save and inspect your downloads first. Photos are limited to 80 items and 64 MB in total. The app warns when it cannot verify a complete photo backup. Saved documents remain under the user's control.

## Verification

The initial build passed 15 local JVM tests, debug lint and unsigned release bundling. The tests cover shared fixtures, invalid timestamps, selection limits, callback validation, upload consent, one-shot requests, polling, anonymous events, storage errors and GPX parsing. Lint reported upgrade and Kotlin style suggestions. A Pixel 7 emulator on Android 17 (API 37, arm64) ran the sample flow with live map tiles and the local document picker. Two synthetic GPX files were merged and the saved XML checked for separate segments and ordered timestamps.

Physical-device checks, real Strava OAuth, private API uploads, account removal, release signing and Play distribution remain release checks. Keep credentials, private recordings, screenshots of real accounts and signing files out of the repository.
