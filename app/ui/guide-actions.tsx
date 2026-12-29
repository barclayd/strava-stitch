import type { Handle } from 'remix/component'
import { routes } from '../routes.ts'
import type { GuideTopic } from '../guide-topics.ts'
import { sampleFor, type ExampleSport } from '../actions/sport-examples.ts'
import { StravaConnect } from './strava.tsx'

const sports: Partial<Record<GuideTopic, ExampleSport>> = {
  runGuide: 'run',
  stopGuide: 'run',
  appleGuide: 'run',
  rideGuide: 'ride',
  batteryGuide: 'ride',
  garminGuide: 'ride',
  indoorGuide: 'swim',
}

export function guideSample(topic?: GuideTopic) {
  const sport = topic && sports[topic]
  const query = sport ? '?sport=' + sport : ''
  const { result } = sampleFor(new URLSearchParams(query))!
  const distances = result.records.map(({ activity }) =>
    Number((activity.distance / 1000).toFixed(2)),
  )
  const gap = result.joins[0].seconds
  return {
    href: routes.demo.href() + query,
    sport: sport ?? 'ride',
    distances,
    total: Number((distances[0] + distances[1]).toFixed(2)),
    gap: Math.floor(gap / 60) + ' min' + (gap % 60 ? ' ' + (gap % 60) + ' sec' : ''),
  }
}

type Sample = ReturnType<typeof guideSample>

export function GuideExample(handle: Handle<{ sample: Sample }>) {
  return () => {
    const { href, sport, distances, total, gap } = handle.props.sample
    return (
      <a
        class="guide-example"
        href={href}
        data-funnel="example_click"
        data-funnel-placement="guide_intro"
      >
        <span class="example-label">
          <span>Sample {sport}</span>
          <span>{total} km</span>
        </span>
        <span class="example-split">
          <strong>{distances[0]} km</strong>
          <span>{gap} gap</span>
          <strong>{distances[1]} km</strong>
        </span>
        <span class="example-link">
          Try the example <span aria-hidden="true">→</span>
        </span>
        <span class="example-free">No account needed</span>
      </a>
    )
  }
}

export function GuideActions(handle: Handle<{ csrf: string; firstname?: string; sample: Sample }>) {
  return () => (
    <aside class="guide-finish" aria-labelledby="guide-finish-title">
      <div>
        <h2 id="guide-finish-title">Ready to merge your activities?</h2>
        <p>Preview the join for free. Your originals stay untouched.</p>
      </div>
      <div class="guide-actions">
        {handle.props.firstname ? (
          <a
            class="button button-dark"
            href={routes.home.href()}
            data-funnel="stitch_click"
            data-funnel-placement="guide"
          >
            Return to your activities <span aria-hidden="true">→</span>
          </a>
        ) : (
          <form data-rmx-document method="post" action={routes.auth.connect.href()}>
            <input type="hidden" name="_csrf" value={handle.props.csrf} />
            <StravaConnect source="guide" />
          </form>
        )}
        <a
          class="button button-outline"
          href={handle.props.sample.href}
          data-funnel="example_click"
          data-funnel-placement="guide"
        >
          Try the example <span aria-hidden="true">→</span>
        </a>
      </div>
    </aside>
  )
}
