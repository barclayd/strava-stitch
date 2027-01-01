import { localeTag, t } from './translate.ts'
import { sportLabel } from '../data/sports.ts'
import { maxPoints, sampleLimitMessage } from '../actions/stitches/merge.ts'

// Server and storage errors keep their original values. Translate only known UI messages.
export function translatedError(message: string) {
  const source = /^Part ([1-8]) · (.+)$/.exec(message)
  if (source) return t('Part') + ' ' + source[1] + ' · ' + t(source[2])
  if (message === sampleLimitMessage)
    return t(
      'Choose activities with up to {0} recorded samples in total. No samples have been removed.',
      maxPoints.toLocaleString(localeTag()),
    )
  const part =
    /^Part (\d+) is still on Strava\. No upload was started\. If you just deleted it, give Strava a moment to update before trying again\.$/.exec(
      message,
    )
  if (part)
    return t(
      'Part {0} is still on Strava. No upload was started. If you just deleted it, give Strava a moment to update before trying again.',
      part[1],
    )
  const original = /^(.+) is still on Strava\. No upload was started\.$/.exec(message)
  if (original) return t('{0} is still on Strava. No upload was started.', original[1])
  const track = /^A track is marked (\w+)\. Choose matching files and the correct sport\.$/.exec(
    message,
  )
  if (track)
    return t(
      'A track is marked {0}. Choose matching files and the correct sport.',
      t(sportLabel(track[1])),
    )
  return t(message)
}
