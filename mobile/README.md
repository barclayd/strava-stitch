# Releasing Stitch on iOS and Android

**Current stage — development builds.** The first release should let an athlete repair a split activity from their phone, check the join, save a backup and deliberately send the result back to Strava. Keep the website available throughout. Test both clients internally before inviting external athletes. Publishing the Worker does not publish either app.

| | iOS and iPadOS | Android |
| --- | --- | --- |
| Implementation | [SwiftUI project](ios/README.md) | [Kotlin and Jetpack Compose project](android/README.md) |
| Development target | iOS 17+, version 1.0.0 (2) | API 28+ with Vulkan 1.0, version 1.0 (2) |
| App identifier | `com.danbarclay.stitch` | `com.barksoft.stitch` |
| First distribution | Internal TestFlight | Google Play internal testing |

## What to verify against the website

Both apps use the [same private API](api.md), server-side recordings, FIT and GPX encoders, original checks, upload claims and bike assignment as the website. The public guidance API and assistant connector have separate permissions. The apps use platform file pickers for local GPX merging. Guides, video, terms, support and assistant setup open the canonical website in the browser.

| Journey | Acceptance check on each platform |
| --- | --- |
| Try Stitch | Choose **Try with sample rides** without an account. Start with both rows unchecked. Drag the list down, pan and pinch the Stitch map, then reset to show both rides above the list. Select them in either order and deselect one. Check that only the chosen route is highlighted and the map stays where you left it. Reselect it and check 26.51 km, 1:10:00 moving and the 3:08 gap. Merge the sample and verify the result says nothing was uploaded. Edit the sample title and save the sample GPX. **Try again** starts empty. |
| Sign in | Open **Connect with Strava** from both the welcome screen and the sample result. After system browser consent, check that the activity list contains only the connected account’s data and the selection starts empty. Check cancel, denial, read-only scope, reconnect, app termination, expired and replayed callbacks, and switching accounts. Confirm the prior athlete’s activities and photos disappear. |
| Choose | Search and page through recordings. Select two to eight, in reverse order too. Check manual entries, overlapping recordings, different sports including Ride and VirtualRide, empty search and the selection limit. Check recent previews and 24-hour expiry. |
| Review | Compare map colours and labels, start times, pauses, distances, elevation and elapsed time with the same web preview. Include an indoor recording without GPS and a sensor-rich FIT. Confirm separated segments across gaps. |
| Back up | Open the merged file and reconstructed originals from the ZIP. Verify source descriptions and available photos. Test incomplete photo capture, low storage, cancellation and expiry. Never rely on temporary photo copies when removing originals. |
| Upload | Verify editable title and description, read-only denial, gap acknowledgement and separate confirmation after manually removing originals. Use only disposable, backed-up test recordings. Test two devices, double taps, a dropped response, sleep, resume, duplicates and an uncertain result. Poll status automatically. Never repeat an uncertain submission. Confirm one merged activity, link, visibility and matching bike where applicable. |
| Local files | Merge two to eight timed GPX files offline. Check segment order and output. Reject overlap, missing timestamps, mixed sports, malformed XML and oversized files. Check that filenames and contents stay on the device. |
| Privacy | Test opt-out before sign-in, ordinary sign-out, disconnect and removal of access in Strava. Verify no identifiers, coordinates, search text or request bodies in analytics. Inspect on-device storage, sharing destinations and backups. |

### Intentional platform differences

App sign-in uses the system browser. Each app session expires after 90 days of inactivity or 12 months from sign-in, whichever comes first. The device stores only the Stitch credential and its current expiry. The apps hold up to 64 MiB of temporary photos for a preview in memory and mark incomplete captures. Verify and save the separate photo archive before switching apps or removing originals. A terminated process can lose those copies. The website uses browser storage. MapLibre on Android currently requires a Vulkan 1.0 capable device. Confirm the supported device catalogue before widening distribution.

### Design and analytics checks

Run from the repository root after `npm ci`. Run the native builds and tests linked above on the same commit.

```sh
npm run mobile:check
npm run build
npm test
npm run typecheck
npm run format
```

Use the [design guide](design/README.md) to compare all three steps at the same width, including larger type, landscape, reduced motion, VoiceOver and TalkBack. CSS values, DM Sans, artwork, map layers and route colours come from the website. Text rasterisation, safe areas and system dialogs vary. Check that the main action remains reachable as text scales and every row can scroll clear of the bottom controls.

Follow the [analytics specification](../docs/analytics.md#native-app-comparisons). Compare one controlled journey per platform with the same web journey in an isolated test environment. Verify exactly one event for each counted step, attribution across browser consent, slow and interrupted requests, backup failures, expiry and delayed bike updates. Confirm no writes when excluded. Automated source checks cover shared event names. Verify delivery separately. Keep all QA traffic out of production counts.

## Release sequence

1. **Prepare distribution in parallel with physical-device QA.** Barksoft should confirm ownership of the identifiers and store names before registering them. Create the Apple app record, signing profiles and internal tester group. Set up and verify the Play Console account, preferably for the publishing organisation, and configure Play App Signing and an upload key. Keep keys out of Git. Confirm the existing Strava approval covers mobile distribution, callback domain, scope and expected volume. Follow [Strava authentication](https://developers.strava.com/docs/authentication/) and [branding guidance](https://developers.strava.com/guidelines/).
2. **Produce signed candidates from one commit.** Record the revision, build numbers, checksums, supported OS versions and any differences from the website. Increment build numbers on subsequent uploads. Archive the SwiftUI app and upload to [TestFlight](https://developer.apple.com/testflight/). Sign an Android App Bundle and create a [Play internal test release](https://support.google.com/googleplay/android-developer/answer/9859348?hl=en). Check both install links with the intended tester accounts.
3. **Exercise the matrix above.** Test on physical devices, including the oldest supported releases, a small phone, a current phone and a tablet. Exercise consent with and without the Strava app installed, weak connectivity, backgrounding and reconnects. Record pass or fail by build. Keep screenshots synthetic and never include credentials. Block distribution on any ownership, privacy, missing backup, unintended upload, duplicate submission or data-loss defect.
4. **Review the native builds with Dan.** Compare the sample and connected journeys with the [approved flow](design/README.md), including the picker, map, action placement and automatic upload progress. Repeat affected tests and refresh screenshots before store submission.
5. **Run an external beta.** Include runners, riders, swimmers and indoor athletes using different devices. Collect reports through the test channels. If using a personal Play account created after 13 November 2023, plan for at least 12 testers continuously opted into a closed test for 14 days before applying for production access. Check [Google’s testing requirements](https://support.google.com/googleplay/android-developer/answer/14151465?hl=en) for the actual account.
6. **Prepare both listings.** Use original icons and synthetic screenshots showing two activities, the join and the resulting activity. Include [support](https://stravastitch.com/privacy#support), [privacy](https://stravastitch.com/privacy#mobile) and [terms](https://stravastitch.com/terms). Document the sample path and provide authorised review access for features behind sign-in. Explain the independent Strava integration, manual removal and backup precautions in review notes. Check [Apple review guidelines](https://developer.apple.com/app-store/review/guidelines/), [App Privacy](https://developer.apple.com/app-store/app-privacy-details/), [Play Data safety](https://support.google.com/googleplay/android-developer/answer/10787469) and the [Health apps declaration](https://support.google.com/googleplay/android-developer/answer/14738291?hl=en). Reconcile permissions, dependencies, manifest and actual collection including fitness, route, account and interaction data before submission.
7. **Release with owner approval.** Pick the initial markets, publish manually after review and expand after observing real use. Check store crash and Android ANR reports alongside `npm run health -- --wrangler`. Check the first day and each complete week against mobile web. Review connection completion, previews, downloads, accepted and completed uploads, slow requests and failures with their denominators. Investigate missing counts before interpreting a change.

### If a release goes wrong

Stop expansion and pause distribution where available. For an unsafe upload path, immediately block new mobile submissions on the Worker while preserving read access, status and backups. Keep the prior API and tile archive compatible with installed builds. Revert the affected server change or ship a corrected build with a higher build number. Verify existing previews, sign-in and pending outcomes before resuming. Never replay an upload as part of recovery.
