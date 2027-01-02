import { readFileSync } from 'node:fs'
import { stitchMark } from '../../app/brand.ts'
import { colours, labelColours } from '../../app/actions/public/format.ts'

// Resolve exact selectors in source order at a 390 CSS pixel touch viewport.
// Support the media conditions used by Stitch instead of silently inheriting
// hover, print, desktop or reduced-motion overrides from later rules.
function matchesPhone(query: string) {
  const width = query.match(/^\((min|max)-width:\s*(\d+)px\)$/)
  if (width) return width[1] === 'min' ? 390 >= Number(width[2]) : 390 <= Number(width[2])
  switch (query) {
    case '(pointer: coarse)':
    case '(any-pointer: coarse)':
    case '(prefers-reduced-motion: no-preference)':
      return true
    case '(forced-colors: active)':
    case '(prefers-reduced-motion: reduce)':
    case '(hover: hover) and (pointer: fine)':
    case '(width: 382px) and (orientation: portrait) and (pointer: coarse) and (display-mode: browser)':
    case 'print':
      return false
    default:
      throw Error('Review the new media condition for native styles: ' + query)
  }
}
const sheet = readFileSync('public/styles.css', 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/^@media ([^{]+)\{([\s\S]*?)^\}/gm, (_, query: string, rules: string) =>
    matchesPhone(query.trim()) ? rules : '',
  )
const rules = [...sheet.matchAll(/([^{}]+)\{([^{}]+)\}/g)]
function property(selector: string, key: string) {
  let value: string | undefined
  for (const [, selectors, body] of rules) {
    if (!selectors.split(',').some((s) => s.trim() === selector)) continue
    for (const field of body.split(';').map((d) => d.trim())) {
      if (field.startsWith(key + ':')) value = field.slice(key.length + 1).trim()
    }
  }
  if (!value) throw Error('Missing ' + selector + ' ' + key)
  return value
}
function px(selector: string, key: string) {
  const value = property(selector, key)
  const token = value.match(/^var\((--[\w-]+)\)$/)
  const raw = token ? property(':root', token[1]) : value
  const length = raw.match(/^(-?\d+(?:\.\d+)?)(px|rem)$/)
  if (!length) throw Error('Expected px or rem for ' + selector + ' ' + key)
  // Resolve rem only for the reference design. Browser and native text settings still scale it.
  return Number(length[1]) * (length[2] === 'rem' ? 16 : 1)
}
function colour(selector: string, key = 'color') {
  const raw = property(selector, key)
  const value = raw.match(/#[a-fA-F0-9]{6}\b/)?.[0] ?? (raw === '#fff' ? '#ffffff' : undefined)
  if (!value) throw Error('Expected solid colour for ' + selector + ' ' + key)
  return value
}
export const palette = {
  ink: colour(':root', '--ink'),
  muted: colour(':root', '--muted'),
  line: colour(':root', '--line'),
  green: colour(':root', '--green'),
  orange: colour(':root', '--orange'),
  paper: colour(':root', 'background'),
  brand: stitchMark[0].fill,
  selected: colour('.ride-row.selected', 'background'),
  selectedBorder: colour('.ride-row.selected', 'border-color'),
  unavailable: colour('.ride-row.unavailable'),
  disabled: colour('.button:disabled', 'background'),
  disabledText: colour('.button:disabled'),
  border: colour('.button-outline', 'border'),
  soft: colour('.connect-section', 'background'),
  body: colour('.connect-description'),
  label: colour('.eyebrow'),
  map: colour('.route-map', 'background-color'),
  mapBorder: colour('.route-map', 'border'),
  danger: colour('.alert'),
  warning: colour('.alert', 'background'),
  warningBorder: colour('.alert', 'border'),
  success: colour('.complete-tick', 'background'),
  white: colour('.button-dark'),
  accent: colour('.together-word'),
  intro: colour('.intro p'),
  step: colour('.example-steps button'),
  stepBorder: colour('.example-steps .step-number', 'border'),
  stepBackground: colour('.steps .current > span', 'background'),
  check: colour('.selected .selection-box', 'background'),
  checkboxBorder: colour('.selection-box', 'border'),
  caption: colour('.ride-topline'),
  stats: colour('.ride-content p'),
  reason: colour('.ride-content .activity-reason'),
  finish: colour('.finish-panel', 'background'),
  badge: colour('.count-badge', 'background'),
  note: colour('.info-banner', 'background'),
  demoBackground: colour('.demo-note', 'background'),
  demoBorder: colour('.demo-note', 'border-top'),
  search: colour('.search', 'background'),
  fieldBorder: colour('.title-input', 'border'),
  toast: colour('#stitch-toast', 'background'),
  toastBorder: colour('#stitch-toast', 'border'),
  toastTime: colour('.toast-time', 'color'),
  dot: colour('.live-dot', 'background'),
  stitching: colour('.toast-patch', 'outline'),
}
export const sizes = {
  gutter: px(':root', '--page-gutter'),
  buttonRadius: px('.button', 'border-radius'),
  buttonHeight: px('.button', 'min-height'),
  panelRadius: px('.activities', 'border-radius'),
  searchRadius: px('.search', 'border-radius'),
  fieldRadius: px('.title-input', 'border-radius'),
  rowRadius: px('.ride-row', 'border-radius'),
  mapHeight: px('.route-map', 'min-height'),
  reviewMapHeight: px('.review-visual .route-map', 'min-height'),
  rowPadding: px('.ride-row', 'padding'),
  headerHeight: px('.site-header', 'min-height'),
  stepSize: px('.example-steps .step-number', 'height'),
  stepGap: px('.example-steps', 'gap'),
  toastRadius: px('#stitch-toast', 'border-radius'),
  patchSize: px('.toast-patch', 'width'),
  patchRadius: px('.toast-patch', 'border-radius'),
}
export const typography = {
  brandSize: px('.brand', 'font-size'),
  heroSize: px('.intro h1', 'font-size'),
  introSize: px('.intro p', 'font-size'),
  stepFontSize: px('.example-steps button', 'font-size'),
  buttonSize: px('.button', 'font-size'),
  statisticSize: px('.summary-number strong', 'font-size'),
  reviewStatisticSize: px('.review-stats strong', 'font-size'),
  rowTitleSize: px('.ride-content h3', 'font-size'),
  headingSize: px('.panel-heading h2', 'font-size'),
  reviewSize: px('.review-heading h1', 'font-size'),
}
const press = property('.button', 'transition').match(/transform (\d+)ms/)
function curve(value: string) {
  const bezier = value.match(/cubic-bezier\(([\d., ]+)\)/)
  if (!bezier) throw Error('Missing timing curve in ' + value)
  return bezier[1].split(',').map(Number)
}
function toastMotion(phase: 'open' | 'leaving') {
  const animation = property("#stitch-toast[data-phase='" + phase + "']", 'animation')
  const duration = animation.match(/(\d+)ms/)
  if (!duration) throw Error('Missing animation duration in ' + animation)
  return { duration: Number(duration[1]), ease: curve(animation) }
}
if (!press) throw Error('Check button motion tokens')
export const motion = {
  duration: Number(press[1]),
  ease: curve(property(':root', '--ease')),
  toastIn: toastMotion('open'),
  toastOut: toastMotion('leaving'),
}
export const routes = colours
export const labels = labelColours
export const weights = [
  ...new Set([...sheet.matchAll(/font-weight:\s*(\d+);/g)].map((m) => Number(m[1]))),
].sort((a, b) => a - b)
