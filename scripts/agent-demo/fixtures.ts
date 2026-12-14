// The demo source has no OAuth, network client or user-supplied activities.
// This wire format is ours. It makes no assumptions about a provider's payloads.
import { exampleRecords } from '../../app/actions/example.ts'
import { merge, recording, type Activity, type Streams } from '../../app/actions/stitches/merge.ts'

export const samples = exampleRecords.map(({ activity, points }) => {
  const start = Date.parse(activity.start_date) / 1000
  const streams: Streams = {
    time: { data: points.map((point) => point.time - start) },
    latlng: { data: points.map((point) => [point.lat, point.lon]) },
    altitude: { data: points.map((point) => point.altitude) },
    distance: { data: points.map((point) => point.distance) },
  }
  return {
    id: activity.id,
    name: activity.name,
    stream: JSON.stringify({ activity, streams }),
  }
})

export function mergeSamples(inputs: string[]) {
  return merge(
    inputs.map((input) => {
      // Match the exact server-issued fixtures before parsing. Never accept
      // arbitrary recordings, real activity IDs or links to external data.
      if (!samples.some((sample) => sample.stream === input)) {
        throw new Error('Only the original synthetic streams can be used in this demo.')
      }
      const { activity, streams }: { activity: Activity; streams: Streams } = JSON.parse(input)
      return recording(activity, streams)
    }),
  )
}
