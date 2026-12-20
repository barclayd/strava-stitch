# Stitch for iPhone and iPad

The SwiftUI app targets iOS 17 and later. It uses the [mobile API](../api.md), the shared website [example](../fixtures/preview.json), and the assets in `Stitch/Design`. MapLibre renders the website’s first-party PMTiles. The sample picker draws tappable native MapLibre layers. The review screen uses Canvas to draw each route separately and leave gaps blank. The local GPX tool reads and writes files on the device.

## Build and test

Start in the repository root on macOS with Xcode and an installed iOS simulator runtime. Open `mobile/ios/Stitch.xcodeproj` and choose the shared **Stitch** scheme, or use the terminal commands below. Swift Package Manager resolves the versions pinned in `Package.resolved`. The checked-in project builds directly. When changing targets, dependencies or files, regenerate it with `xcodegen generate --spec mobile/ios/project.yml`. This project was checked with Xcode 27.3 and XcodeGen 2.45.4.

Choose an available iPhone simulator from the first command. Replace the example placeholder with that simulator’s identifier. The app uses the system’s selected Xcode installation.

```sh
xcrun simctl list devices available
udid='<simulator-identifier>'
xcrun simctl bootstatus "$udid" -b
xcodebuild -project mobile/ios/Stitch.xcodeproj -scheme Stitch \
  -destination "platform=iOS Simulator,id=$udid" \
  -derivedDataPath "$PWD/tmp/ios/build" \
  -clonedSourcePackagesDirPath "$PWD/tmp/ios/spm" \
  -parallel-testing-enabled NO build test
xcrun simctl install "$udid" tmp/ios/build/Build/Products/Debug-iphonesimulator/Stitch.app
xcrun simctl launch --terminate-running-process "$udid" com.danbarclay.stitch -excludeAnalytics
```

The launch flag bypasses saved sessions, disables analytics and hides live community notifications. For an account test, launch without the flag against the deployed API. Debug builds and simulators default to excluding analytics. A physical-device Release build follows the website’s default. **Privacy preferences** lets the user opt out separately on that device. Automated tests use synthetic responses and suppress analytics.

To check compilation for a generic iOS device without signing, run the following command.

```sh
xcodebuild -project mobile/ios/Stitch.xcodeproj -scheme Stitch -configuration Release \
  -destination 'generic/platform=iOS' CODE_SIGNING_ALLOWED=NO \
  -derivedDataPath "$PWD/tmp/ios/build" \
  -clonedSourcePackagesDirPath "$PWD/tmp/ios/spm" build
```

## Review on a simulator

1. Tap **Try with sample rides**. Tap the second part directly on the map and check that only its half of the route fills in. Drag the list down, pinch and pan, then use **Fit both rides**. Tap the heading to reopen the list. On iPad and in landscape the panel sits on the left. Select the first part to see chronological labels. Deselect either part to disable **Review stitch**.
2. Select both parts, tap **Review stitch** and check the map, timeline and gap. Tap **Merge sample rides**. Verify that the result offers **Connect with Strava** and **Try again**. Use the sample options to edit the title, reset it and save a sample GPX to Files. The sample never submits a Strava upload.
3. Open **Merge GPX files** from the home screen menu. Choose two matching recordings in reverse order and preview them. Check overlapping and wrong-sport files as well. Each input must contain one recorded track. The combined limits are eight files, 24 MB and 200,000 points.
4. Exercise larger Dynamic Type, Reduce Motion, VoiceOver, an iPad split view and slow or offline map loading before distribution.

## Private data and release checks

- The Apple bundle ID is `com.danbarclay.stitch`. Keep the shared OAuth callback scheme independent of the bundle ID.
- The system authentication session uses state and S256 PKCE. The callback accepts only the pending code and matching state at `com.barksoft.stitch://auth/callback`. Stitch stores its own session in a device-only Keychain item. Strava tokens stay on the server. Do not embed credentials in the project.
- The app uses the Files picker. It requests no Photos, location, HealthKit, camera, background processing or notification permissions. Strava supplies the recordings and available photo references. A map tile request can reveal the viewed area to Stitch’s host. The app sends no activity geometry to another map provider.
- Photo copies and exports waiting for a destination are temporary. The gallery retains up to 64 MiB of images in memory for one preview. Save and inspect the activity ZIP and the separate photo ZIP before removing originals. A partial archive is marked incomplete. Explicit exports stay at the chosen destination after logout.
- Test the deployed callback, cancelled login, revoked access, real activity pagination and a private end-to-end merge on an authorised test account. Verify uploaded title, description, sport, gear where eligible, visibility and backup contents. No activity is ever deleted by the app. Only an explicit confirmation or retry can submit the merged activity. A lost response triggers status reads only. Reopen the recent preview if the app exits during processing.
- Before a beta or store release, review the built app’s privacy report, `PrivacyInfo.xcprivacy`, dependency manifests, current [Stitch privacy notice](https://stravastitch.com/privacy) and [Apple’s App Privacy criteria](https://developer.apple.com/app-store/app-privacy-details/). Confirm the App Store Connect disclosures against actual data retention and analytics. Recheck Strava brand approval, app identifier, team, signing and export compliance. The project includes no development team or distribution credentials.
