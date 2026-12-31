import { clientEntry, on, type Handle, type RemixNode } from 'remix/component'
import { routes } from '../../routes.ts'
import { RouteMap } from '../../ui/public/route-map.tsx'
import { colours, labelColours, duration, km, day, time, type ActivitySummary } from './format.ts'
import { track } from './interactions.ts'
import type { ClientEvent } from '../../analytics.ts'
import { sportLabel } from '../../data/sports.ts'

type WorkspaceProps = {
  activities: ActivitySummary[]
  csrf: string
  connected: boolean
  page: number
  hasMore: boolean
}

// Compare the full recording windows, including pauses. The displayed local
// clock can change between parts. The server checks the actual samples again.
function overlapReason(activity: ActivitySummary, chosen: ActivitySummary[]) {
  if (!Number.isFinite(activity.elapsed) || activity.elapsed < 0) return
  const start = Date.parse(activity.startUtc)
  const part = chosen.findIndex((other) => {
    const otherStart = Date.parse(other.startUtc)
    return (
      other.id !== activity.id &&
      Number.isFinite(other.elapsed) &&
      other.elapsed >= 0 &&
      start <= otherStart + other.elapsed * 1000 &&
      otherStart <= start + activity.elapsed * 1000
    )
  })
  if (part >= 0) return `Overlaps with Part ${part + 1}.`
}

// Only the no-GPS examples use a timeline in place of a map.
export function SampleTimeline(handle: Handle<{ activities: ActivitySummary[] }>) {
  return () => {
    const [first, second] = handle.props.activities
    const end = (part: ActivitySummary) =>
      new Date(Date.parse(part.start) + part.elapsed * 1000).toISOString()
    return (
      <figure class="split-run">
        <ol>
          {second && (
            <>
              <li>
                <strong>{first.name}</strong>
                <span>
                  {time(first.start)}–{time(end(first))}
                </span>
              </li>
              <li>
                <strong>Break</strong>
                <span>
                  {time(end(first))}–{time(second.start)}
                </span>
              </li>
              <li>
                <strong>{second.name}</strong>
                <span>
                  {time(second.start)}–{time(end(second))}
                </span>
              </li>
            </>
          )}
        </ol>
        <figcaption>
          {second
            ? 'Recorded without GPS. The FIT file keeps the recorded times and distances.'
            : 'Choose both recordings to see the timeline.'}
        </figcaption>
      </figure>
    )
  }
}

function Selection(
  handle: Handle<{
    connected: boolean
    chosen: ActivitySummary[]
    csrf: string
    onSubmit: () => void
    children: RemixNode
  }>,
) {
  return () => {
    const { connected, chosen, csrf, onSubmit, children } = handle.props
    if (!connected) return <div>{children}</div>
    return (
      <form
        id="stitch-selection"
        data-rmx-document
        action={routes.stitches.create.href()}
        method="post"
        mix={on('submit', onSubmit)}
      >
        <input type="hidden" name="_csrf" value={csrf} />
        {chosen.map((r) => (
          <input key={r.id} type="hidden" name="activities" value={r.id} />
        ))}
        {children}
      </form>
    )
  }
}

export function WorkspaceContent(
  handle: Handle<
    WorkspaceProps & {
      example?: {
        selected: number[]
        onSelection: (ids: number[]) => void
        onPreview: (event: MouseEvent) => void
      }
    }
  >,
) {
  let selected = new Set<number>(),
    query = '',
    pending = false,
    selectionError = ''
  if (!handle.props.connected)
    selected = new Set(handle.props.activities.slice(0, 2).map((r) => r.id))
  const counted = new Set<ClientEvent>()
  function once(event: ClientEvent) {
    if (!handle.props.connected || handle.props.example || counted.has(event)) return
    counted.add(event)
    track(event)
  }
  let searchTimer: ReturnType<typeof setTimeout> | undefined
  function matches(r: ActivitySummary) {
    return (r.name + ' ' + day(r.start) + ' ' + sportLabel(r.sport))
      .toLowerCase()
      .includes(query.toLowerCase())
  }
  function currentSelection() {
    return handle.props.example ? new Set(handle.props.example.selected) : selected
  }
  function updateSelection(value: Set<number>) {
    selected = value
    if (value.size === 1) once('selection_first')
    if (value.size === 2) once('selection_pair')
    handle.props.example?.onSelection([...value])
    handle.update()
  }
  function selectedActivities(ids: Set<number>) {
    return handle.props.activities
      .filter((r) => ids.has(r.id))
      .sort((a, b) => Date.parse(a.startUtc) - Date.parse(b.startUtc))
  }
  function toggle(id: number) {
    const selected = currentSelection()
    const activity = handle.props.activities.find((r) => r.id === id),
      chosen = selectedActivities(selected),
      first = chosen[0],
      conflict = activity && overlapReason(activity, chosen)
    selectionError = ''
    if (selected.has(id)) selected.delete(id)
    else if (!activity || activity.unavailable)
      selectionError = activity?.unavailable ?? 'Activity unavailable.'
    else if (first && first.sport !== activity.sport)
      selectionError = `Choose ${sportLabel(first.sport)} activities for this stitch, or deselect them to start another sport.`
    else if (conflict) selectionError = conflict
    else if (selected.size < 8) selected.add(id)
    else selectionError = 'Choose up to eight activities at a time.'
    updateSelection(selected)
  }
  return () => {
    const { activities, csrf, connected, page, hasMore } = handle.props
    const selected = currentSelection()
    const chosen = selectedActivities(selected)
    const noGpsSample = !connected && activities.every((a) => !a.coordinates.length)
    const selectedSport = chosen[0]?.sport
    const showSportHint =
      selectedSport && activities.some((r) => !r.unavailable && r.sport !== selectedSport)
    const visible = activities.filter(matches)
    const metres = chosen.reduce((n, r) => n + r.distance, 0),
      moving = chosen.reduce((n, r) => n + r.moving, 0)
    return (
      <div class="workspace">
        <section class="activities" aria-labelledby="activities-title">
          <div class="panel-heading">
            <h2 id="activities-title">
              {connected
                ? 'Your Activities'
                : 'Try it with a sample ' +
                  sportLabel(activities[0]?.sport ?? 'Ride').toLowerCase()}
            </h2>
            <span class="count-badge">{activities.length}</span>
          </div>
          <p
            class="panel-description"
            id="activity-instructions"
            aria-live="polite"
            aria-atomic="true"
          >
            {showSportHint ? (
              <>
                Only <strong>{sportLabel(selectedSport)}</strong> activities can be added. Clear
                your selection to switch sports.
              </>
            ) : (
              'Choose two to eight activities of the same sport. We’ll put them in order.'
            )}
          </p>
          {connected ? (
            <label class="search">
              <span aria-hidden="true">⌕</span>
              <input
                type="search"
                placeholder="Name, date or sport…"
                aria-label="Search activities on this page"
                value={query}
                mix={on('input', (e) => {
                  query = e.currentTarget.value
                  clearTimeout(searchTimer)
                  if (query.trim())
                    searchTimer = setTimeout(() => {
                      if (!handle.signal.aborted && !handle.props.activities.some(matches))
                        once('selection_empty_search')
                    }, 500)
                  handle.update()
                })}
              />
            </label>
          ) : (
            <div class="demo-note">
              EXAMPLE ACTIVITIES <span>{noGpsSample ? 'No GPS' : 'Peak District, UK'}</span>
            </div>
          )}
          <Selection
            connected={connected}
            chosen={chosen}
            csrf={csrf}
            onSubmit={() => {
              pending = true
              handle.update()
            }}
          >
            <div class="ride-list">
              {visible.map((r) => {
                const index = chosen.findIndex((c) => c.id === r.id),
                  active = index >= 0,
                  differentSport = selectedSport !== undefined && selectedSport !== r.sport,
                  reason =
                    r.unavailable ?? (!active && !differentSport && overlapReason(r, chosen)),
                  unavailable = !!reason || differentSport
                return (
                  <label
                    class={
                      'ride-row' + (active ? ' selected' : '') + (unavailable ? ' unavailable' : '')
                    }
                    key={r.id}
                    mix={on('click', (event) => {
                      if (event.isTrusted && unavailable && !r.unavailable)
                        once(differentSport ? 'selection_sport' : 'selection_overlap')
                    })}
                  >
                    <input
                      type="checkbox"
                      checked={active}
                      disabled={unavailable}
                      aria-describedby={
                        reason
                          ? `activity-${r.id}-reason`
                          : differentSport
                            ? `activity-${r.id}-sport activity-instructions`
                            : undefined
                      }
                      aria-label={'Select ' + r.name}
                      mix={on('change', () => toggle(r.id))}
                    />
                    <span
                      class={unavailable ? 'selection-lock' : 'selection-box'}
                      aria-hidden="true"
                    >
                      {active ? '✓' : ''}
                    </span>
                    <div class="ride-content">
                      <div class="ride-topline">
                        <span>
                          {day(r.start)} · {time(r.start)}
                        </span>
                        <span
                          id={`activity-${r.id}-sport`}
                          class="ride-order"
                          style={active ? { color: labelColours[index] } : undefined}
                        >
                          {active ? 'PART ' + (index + 1) : sportLabel(r.sport)}
                        </span>
                      </div>
                      <h3>{r.name}</h3>
                      {active && <span class="activity-sport">{sportLabel(r.sport)}</span>}
                      <p>
                        <span>
                          {km(r.distance)} <small>km</small>
                        </span>
                        <span>{duration(r.moving)}</span>
                        {!noGpsSample && (
                          <span>
                            {Math.round(r.elevation)} <small>m ↗</small>
                          </span>
                        )}
                      </p>
                      {reason && (
                        <p class="activity-reason" id={`activity-${r.id}-reason`}>
                          {reason}
                        </p>
                      )}
                    </div>
                  </label>
                )
              })}
              {!visible.length && (
                <div class="list-empty">
                  <h3>{activities.length ? 'No matching activities' : 'No activities here yet'}</h3>
                  <p>
                    {activities.length
                      ? 'Try a different name, date, or sport.'
                      : 'Try another page or record an activity in Strava.'}
                  </p>
                </div>
              )}
            </div>
            {connected && (page > 1 || hasMore) && (
              <div class="pagination">
                {page > 1 ? (
                  <a href={routes.home.href() + '?page=' + (page - 1)}>← Newer</a>
                ) : (
                  <span />
                )}
                <span>Page {page}</span>
                {hasMore ? (
                  <a href={routes.home.href() + '?page=' + (page + 1)}>Older →</a>
                ) : (
                  <span />
                )}
              </div>
            )}
            <div class="selection-footer">
              <div class="selection-controls">
                <span class="selected-caption" aria-live="polite">
                  {selected.size} {selected.size === 1 ? 'activity' : 'activities'} selected
                </span>
                {selected.size > 0 && (
                  <button
                    class="text-button"
                    type="button"
                    mix={on('click', () => {
                      selected.clear()
                      selectionError = ''
                      updateSelection(selected)
                    })}
                  >
                    Clear selection
                  </button>
                )}
              </div>
              {selectionError && <p role="alert">{selectionError}</p>}
              {connected ? null : handle.props.example ? (
                <button
                  class="button button-dark wide"
                  data-funnel="example_review_click"
                  data-funnel-placement="example"
                  type="button"
                  disabled={selected.size < 2}
                  mix={on('click', (event) => handle.props.example?.onPreview(event))}
                >
                  Review this join <span aria-hidden="true">→</span>
                </button>
              ) : (
                <a
                  class={'button button-dark wide' + (selected.size < 2 ? ' disabled' : '')}
                  data-funnel="example_click"
                  data-funnel-placement="home"
                  href={selected.size >= 2 ? routes.demo.href() : undefined}
                  aria-disabled={selected.size < 2}
                >
                  Preview this example <span>→</span>
                </a>
              )}
            </div>
          </Selection>
        </section>
        {connected && (
          <div class="preview-action">
            <button
              class="button button-dark"
              form="stitch-selection"
              data-funnel="preview_click"
              data-funnel-placement="home"
              type="submit"
              disabled={selected.size < 2 || pending}
            >
              {pending ? (
                <>
                  <span class="spinner" /> Reading your activities…
                </>
              ) : (
                <>
                  Preview stitched activity <span>→</span>
                </>
              )}
            </button>
          </div>
        )}
        <section class="visual-panel" aria-label="Your selected activities">
          {noGpsSample ? (
            <SampleTimeline activities={chosen} />
          ) : (
            <RouteMap
              tracks={chosen.map((r) => ({ id: r.id, name: r.name, coordinates: r.coordinates }))}
            />
          )}
          <div class="route-summary">
            <div class="summary-number">
              <strong>
                {km(metres)}
                <small> km</small>
              </strong>
              <span>Combined distance</span>
            </div>
            <div class="summary-number">
              <strong>{duration(moving)}</strong>
              <span>Moving time</span>
            </div>
          </div>
          {(!connected || chosen.length > 0) && (
            <div class="route-legend">
              {chosen.map((r, i) => (
                <span key={r.id}>
                  <i style={{ background: colours[i] }} />
                  Part {i + 1}
                </span>
              ))}
              {!connected && (
                <span class="legend-note">Illustrative sample · no account needed</span>
              )}
            </div>
          )}
        </section>
      </div>
    )
  }
}

export const Workspace = clientEntry(
  '/client/workspace.js#Workspace',
  function Workspace(handle: Handle<WorkspaceProps>) {
    return () => <WorkspaceContent {...handle.props} />
  },
)
