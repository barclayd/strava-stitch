import { stitchMark, stitchViewBox } from '../app/brand.ts'

export function stitchPaths(colour: 'fill' | 'onGreen') {
  return stitchMark.map((part) => `<path fill="${part[colour]}" d="${part.d}"/>`).join('')
}

export const stitchSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="28" height="32" viewBox="${stitchViewBox}">${stitchPaths('fill')}</svg>`

// The browser needs rounded corners. Home screens apply their own mask.
export function stitchIcon(size: number, rounded: boolean) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="-27 -21 154 154">
  <rect x="-27" y="-21" width="154" height="154" rx="${rounded ? 38 : 0}" fill="${stitchMark[0].fill}"/>
  ${stitchPaths('onGreen')}
</svg>\n`
}
