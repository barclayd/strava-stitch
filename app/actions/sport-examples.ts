import { exampleMerge, examplePreview, previewOf } from './example.ts'
import { fileFormat, merge, type Point, type Recording } from './stitches/merge.ts'
import type { Sport } from '../data/sports.ts'
import { routes } from '../routes.ts'

// Synthetic samples only. The clocks and distances match the worked examples in the guides.
function recording(
  id: number,
  sport: Sport,
  name: string,
  description: string,
  clock: string,
  minutes: number,
  distance: number,
  startPosition?: { lat: number; lon: number },
): Recording {
  const start = '2026-09-06T' + clock + 'Z'
  const startSeconds = Date.parse(start) / 1000
  const points: Point[] = []
  const seconds = minutes * 60
  const steps = seconds / 15
  let position = startPosition
  for (let i = 0; i <= steps; i++) {
    // Walk a winding illustrative path in equal distance steps. No points span the break.
    if (position && i > 0) {
      const t = id - 1 + i / steps
      const angle =
        t * Math.PI + 0.65 * Math.sin(13 * t) - 0.44 * Math.cos(26 * t) + 0.18 * Math.sin(48 * t)
      const degrees = distance / steps / 111195
      position = {
        lat: position.lat + degrees * Math.cos(angle),
        lon: position.lon + (degrees * Math.sin(angle)) / Math.cos((position.lat * Math.PI) / 180),
      }
    }
    points.push({
      ...position,
      time: startSeconds + i * 15,
      distance: (distance * i) / steps,
      ...(position ? { altitude: 100 + (id === 1 ? i / steps : 1 - i / steps) * minutes } : {}),
    })
  }
  return {
    activity: {
      id,
      name,
      description,
      sport_type: sport,
      start_date: start,
      start_date_local: start,
      moving_time: seconds,
      elapsed_time: seconds,
      distance,
      total_elevation_gain: position && id === 1 ? minutes : 0,
    },
    points,
  }
}

function examples() {
  const run = recording(
    1,
    'Run',
    'First 5 km',
    'I hit Finish at the crossing.',
    '08:00:00',
    30,
    5000,
    { lat: 53.24, lon: -1.68 },
  )
  const ride = recording(
    1,
    'Ride',
    'Garmin ride',
    'My Garmin ran out of battery.',
    '09:27:18',
    75,
    31200,
    { lat: 53.24, lon: -1.87 },
  )
  return {
    run: {
      heading: 'One run, two recordings.',
      intro: 'You hit Finish at 5 km. See how a three-minute stop affects your 10 km run.',
      result: merge([
        run,
        recording(
          2,
          'Run',
          'Last 5 km',
          'I restarted at the same crossing.',
          '08:33:00',
          30,
          5000,
          { lat: run.points.at(-1)!.lat!, lon: run.points.at(-1)!.lon! },
        ),
      ]),
    },
    ride: {
      heading: 'One ride, two devices.',
      intro:
        'Your Garmin died mid-ride. See where the phone picked up and what happened to the missing 3 minutes 45 seconds.',
      result: merge([
        ride,
        recording(
          2,
          'Ride',
          'Home by phone',
          'I rode on before starting my phone.',
          '10:46:03',
          45,
          18400,
          { lat: ride.points.at(-1)!.lat! - 0.009, lon: ride.points.at(-1)!.lon! },
        ),
      ]),
    },
    swim: {
      heading: 'One swim, two recordings.',
      intro:
        'Two 20-minute swims with five minutes at the wall. See what the FIT file keeps without GPS.',
      result: merge([
        recording(1, 'Swim', 'First swim', 'An easy start in the pool.', '07:00:00', 20, 800),
        recording(2, 'Swim', 'Second swim', 'Back in after a break.', '07:25:00', 20, 800),
      ]),
    },
    indoor: {
      heading: 'Two sessions on the trainer.',
      intro:
        'Join two virtual rides without a GPS track. See how a four-minute break changes the elapsed time.',
      result: merge([
        recording(
          1,
          'VirtualRide',
          'Warm-up',
          'An easy spin on the trainer.',
          '18:00:00',
          10,
          4000,
        ),
        recording(
          2,
          'VirtualRide',
          'Tempo ride',
          'Steady effort after a short break.',
          '18:14:00',
          30,
          15000,
        ),
      ]),
    },
  }
}
const samples = examples()
export type ExampleSport = keyof typeof samples

export function sampleFor(params: URLSearchParams) {
  const sport = params.get('sport')
  if (sport === null) return { result: exampleMerge, preview: examplePreview }
  if (!Object.hasOwn(samples, sport) || params.getAll('sport').length !== 1) return
  const { result, heading, intro } = samples[sport as ExampleSport]
  return {
    result,
    preview: {
      ...previewOf(result),
      sample: {
        heading,
        intro,
        format: fileFormat(result.records),
        download: routes.demoDownload.href() + '?sport=' + sport,
      },
    },
  }
}
