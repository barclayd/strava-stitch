# Stitch native design

The two apps share a light theme with the mobile website. SwiftUI and Compose use native text, controls and layout. The source for colours, dimensions, motion and the default type scale is [the web stylesheet](../../public/styles.css). The eight line and label colour pairs come from [the route formatter](../../app/actions/public/format.ts).

## Updating the design

Run these commands from the repository root after a change to the website's styles, SVGs, fonts, route colours or map style.

```sh
npm run mobile:design
npm run mobile:check
node --import remix/node-tsx --test mobile/design/design.test.ts
```

Check the generated Swift and Kotlin diffs alongside both builds. `npm test` also runs these checks. Update the measured assertions in `design.test.ts` only after confirming a deliberate web change at 390 CSS pixels. If the CSS gains new media conditions, teach `tokens.ts` to resolve them for a touch viewport. The extractor reads the site's formatted rules and exact selectors in source order. It does not implement a general CSS cascade.

- Edit `themes.ts` for native bindings. `StitchDesign.swift` and `Design.kt` are generated. A CSS pixel maps to one point on iOS and one dp on Android at the reference size. Text respects Dynamic Type and Android font scale.
- The app icons derive from [the favicon](../../public/favicon.svg). The OS masks the square iOS icon or Android adaptive layers. The header, recent-stitch patch and Strava artwork use the site's original SVG paths. Android carries raster versions at 4×.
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

Use the public synthetic Peak District example. Enable the analytics exclusion during QA and keep personal activities out of screenshots.

1. Compare the website and both apps at 390, 402 and 412 logical pixels at default text size. Exclude system bars from measurements. Check the 80-point header, 18-point gutter, 39-point heading, 24-point step markers, 300-point Choose map and 310-point Review map. Check the amber and green routes, labels, statistics, picker, timeline and finish form. Native line breaks and system dialogs can differ. The free-merging ribbon sits in the native footer so controls remain clear.
2. With a fresh install and network access, verify the map shows roads, land, water and place labels near Bakewell. Confirm the two coloured routes line up with the roads after zoom, reset and changing selection. Check attribution is readable and reachable. Repeat offline and verify the route remains visible without tiles. If the archive changes, keep the previous archive available for already released clients.
3. Check small and large phones, tablets, landscape, large text and reduced motion. Confirm VoiceOver and TalkBack announce the current step and selected or unavailable activities. Verify the toast can be dismissed and the keyboard never hides upload confirmation or progress. Use test fixtures for overlap, mixed sports, retry and completion.
