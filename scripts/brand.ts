import { stitchMark, stitchViewBox } from '../app/brand.ts'

export function stitchPaths(colour: 'fill' | 'onGreen') {
  return stitchMark.map((part) => `<path fill="${part[colour]}" d="${part.d}"/>`).join('')
}

export const stitchSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="28" height="32" viewBox="${stitchViewBox}">${stitchPaths('fill')}</svg>`

// The PNG and browsers that ignore SVG colour schemes need a green that works
// on both light and dark tabs. Leave the background and seam transparent.
export function stitchFavicon(size: number) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="${stitchViewBox}">
  <style>@media (prefers-color-scheme: dark) { path:first-of-type { fill: #a8d4c5 } path:last-of-type { fill: ${stitchMark[1].onGreen} } }</style>
  <path fill="#498976" d="${stitchMark[0].d}"/>
  <path fill="${stitchMark[1].fill}" d="${stitchMark[1].d}"/>
</svg>\n`
}

// Native app icons keep an opaque background and the system applies its mask.
export function stitchAppIcon(size: number) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="-27 -21 154 154">
  <rect x="-27" y="-21" width="154" height="154" fill="${stitchMark[0].fill}"/>
  ${stitchPaths('onGreen')}
</svg>\n`
}
