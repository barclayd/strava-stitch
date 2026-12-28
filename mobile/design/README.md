# Stitch native design

SwiftUI and Compose share Stitch's light palette, DM Sans, artwork and route colours with the website. [The web stylesheet](../../public/styles.css) supplies the brand tokens. Each platform controls navigation, search, touch targets, sheets, safe areas and text scaling. The website's hero, step tabs and inline map heights are web layout references.

## Welcome and sample rides

Keep the signed-out path short. The sample runs on bundled recordings and never requests Strava authorisation, uploads an activity or records a real conversion.

1. **Welcome.** Pair the Stitch mark with an illustrated route over contour lines. Label the two halves with their part numbers and distances. Under “Two recordings. One activity.” offer the official Connect with Strava button, followed by “Try with sample rides” and “No account needed”.
2. **Select both rides.** Open a draggable sheet over the interactive Peak District map. Start with two unchecked rows and two dashed tracks. Tap a track or its row to turn the track solid green or amber and show a checkmark. Deselecting it restores the dashes. With both selected, show the part numbers in chronological order, the combined distance and moving time. Enable “Review stitch”.
3. **Review the join.** Fit the route in the visible portion of the map. In the details sheet, show the two parts, the time gap and the distance between their endpoints. The sample action is “Merge sample rides”. Keep account upload controls out of this path.
4. **Result.** Lead with “Sample rides merged” and “Nothing was uploaded to Strava.” Show the route, title and statistics before “Ready to merge your own?” and the official Connect button. Keep sample editing and GPX download in the Sample menu. Edits stay on the device and the GPX retains the example data. “Try again” clears the sample selection. Signing in from either entry point opens the athlete's own recordings with an empty selection.

## Connected activities

- **Pick.** Put the search field and a compact Recent stitches summary above recordings grouped by local day. Keep selections across searches. Show part numbers in time order even when the newest row comes first. Pair a lock with a reason for overlap, mixed sport and unavailable recordings. Anchor the selected count, distance, moving time and “Review stitch” at the bottom.
- **Review.** Use the same map and draggable details sheet as the sample review. Show where each part ends and the next begins without drawing a connecting line. Explain missing GPS and retain the timeline for indoor recordings.
- **Confirm.** Keep the title, description and backup controls reachable. Both the gap review and upload confirmations start unchecked. Make manual removal of originals a separate, explicit step if Strava requires it. Stitch never deletes originals automatically.
- **Follow the upload.** Show the current operation and update it automatically. Keep the user’s way back to recent stitches visible. Distinguish an interrupted check, a duplicate or an uncertain result from a confirmed upload. Only offer “View on Strava” when the server returns the created activity. Avoid assumptions about whether originals still exist.

## Maps and sheets

Use MapLibre and the recording coordinates for the sample picker and both review screens. Reserve the contour illustration for the welcome screen and the route summary for the result. Keep the first sample track green and the second amber regardless of selection order. Outline the tracks in white so they remain distinct over roads and fields. Preserve the gap between recorded endpoints.

On a portrait phone, open the sample picker with the ride list and next action in view. Keep a visible handle and a labelled control for people who cannot drag. Collapse the sheet to explore the map, then reopen it to reach both rows. Allow scrolling where content exceeds the available height.

Allow pan, pinch and reset on the exposed map. Keep map attribution reachable and fit the route clear of the controls and sheet on reset. Selecting a ride should preserve the user's pan and zoom. Changing the sheet height or camera must preserve the selection. If a tap near the join could select either track, leave the selection unchanged. Both rows remain available for precise selection and screen readers.

## Platform details

Use the same Stitch colours, artwork and route order on both platforms. Keep the primary action clear of system insets and let the final row scroll above it. Preserve the aspect ratio and colours of the [official Strava artwork](https://developers.strava.com/guidelines/).

- **iOS.** Use inset lists with circular markers. The SwiftUI sample picker sheet has collapsed, fitted and large detents. In wide or landscape layouts use a floating panel beside the route to leave the map accessible. Double-tap to zoom in the picker and use “Fit both rides” to reset.
- **Android.** Use Material search, rounded rows with route outlines, square selection markers and a Material bottom sheet with collapsed and expanded positions. Keep zoom and fit controls above the sheet.

[The route formatter](../../app/actions/public/format.ts) supplies eight colour pairs. Use `StitchDesign.routes` for map strokes and `StitchDesign.labels` for text and numbered markers. Against white the amber route stroke has a contrast ratio of 2.60:1 and the corresponding label has 5.35:1. White text on Stitch green has 7.33:1 contrast. Keep reasons for unavailable rows at full opacity. Always provide a non-colour cue for selection, errors and completion.

## Updating the design

Run these commands from the repository root after a change to the website's styles, SVGs, fonts, route colours or map style.

```sh
npm run mobile:design
npm run mobile:check
node --import remix/node-tsx --test mobile/design/design.test.ts
```

Check the generated Swift and Kotlin diffs alongside both builds. `npm test` also runs these checks. Update the measured assertions in `design.test.ts` only after confirming a deliberate web change at 390 CSS pixels. If the CSS gains new media conditions, teach `tokens.ts` to resolve them for a touch viewport. The extractor reads the site's formatted rules and exact selectors in source order. It does not implement a general CSS cascade.

- Edit `themes.ts` for native bindings. `StitchDesign.swift` and `Design.kt` are generated. A CSS pixel maps to one point on iOS and one dp on Android at the reference size. Native views can use larger labels and controls. Keep custom text responsive to Dynamic Type and Android font scale.
- Edit [the Stitch mark](../../app/brand.ts) for the header, share cards, favicon and native icons. Run `npm run mobile:design` to regenerate the checked-in favicon and mobile assets. Both platforms mask the square launcher artwork. The recent-stitch patch and Strava artwork retain their original SVG paths. Android carries raster versions at 4×.
- The font comes from [the web DM Sans variable font](../../public/fonts/dm-sans.woff2) and retains the variable weight axis. Both apps include [the SIL Open Font License](../../public/fonts/LICENSE-dm-sans.txt). Android packages the same bytes as a Compose font resource and as a MapLibre asset.
- Both `basemap.json` files derive from [the web style](../../app/ui/public/map-style.ts). The native style uses bundled DM Sans through [MapLibre local fonts](https://maplibre.org/roadmap/maplibre-native/writing-systems/) in place of browser Arial. It keeps the full label layers. Stitch serves the versioned PMTiles archive. No glyph server, sprite service or third-party tile host is configured.

### Refreshing the font

Only a web font change requires FontTools. Keep the uncompressed variable TTF in the iOS bundle as the shared source and verify its hash against `font.json`. To restore it or intentionally refresh both hashes, run the following.

```sh
python3 -m venv tmp/native-font
tmp/native-font/bin/pip install fonttools==4.69.1 brotli==1.2.1
tmp/native-font/bin/fonttools ttLib.woff2 decompress public/fonts/dm-sans.woff2 -o mobile/ios/Stitch/Design/DMSans.ttf
shasum -a 256 public/fonts/dm-sans.woff2 mobile/ios/Stitch/Design/DMSans.ttf
```

After an intentional font change check the registered PostScript name in `themes.ts`, review the licence, update `font.json` and regenerate.

## Visual checks for a release

Use the [Peak District preview](../fixtures/preview.json) for the sample and the [synthetic picker](../fixtures/picker.json) for signed-in tests. Exclude analytics during QA. Use synthetic data for every screenshot and separate sample evidence from connected-account checks.

1. Enter the sample twice, selecting a different ride first each time. Tap the track on the map, deselect it using its row and verify the checkmark and dashes stay in sync. Check 13.53 km for “Out into the hills” or 12.98 km for “The way home”. Both halves together show 26.51 km, 1:10:00 moving and 434 m climbing. Verify the 3:08 gap and 123 m separation. Try again, then confirm that the sample stays separate from a newly connected account.
2. On a fresh install, check roads, land, water and labels near Bakewell in the picker and review. Drag each sheet in both directions, scroll its contents and use the labelled control. Pan, pinch and reset on the exposed map. The tracks and markers should move with the map. Return from review with both rides selected, deselect one and verify that only its track returns to dashes. Repeat offline and verify the route stays visible without tiles. If the archive changes, keep the previous archive available for released clients.
3. In the signed-in fixture, Canal walk belongs on 5 September in local time despite its 4 September UTC date. Search for one selected ride and clear the query. Watch recording overlaps both halves and Indoor warm-up is a virtual ride. Neither can join this pair. Check resuming a pending stitch and reopening a completed one.
4. Exercise narrow phones, tablets, landscape and large text. Check that the Sample label, all three metrics and the last activity row are readable. Check search and editing with the keyboard open. Verify that the community notice leaves primary controls available. Use [Apple's 44 pt default](https://developer.apple.com/design/human-interface-guidelines/accessibility) and [Android's 48 dp minimum](https://developer.android.com/develop/ui/compose/accessibility/api-defaults) as touch target guides.
5. With VoiceOver or TalkBack, verify names, selected part order, lock reasons and progress announcements. Check reduced motion. Verify that the sample result never offers a link to an invented Strava activity.
