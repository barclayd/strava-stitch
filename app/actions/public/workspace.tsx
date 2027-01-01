import { pairHint } from './pairs.ts'
import { restoreSelection } from './language-selection.ts'
import { t } from '../../i18n/translate.ts'
import { clientEntry, on, type Handle, type RemixNode } from 'remix/component'
import { routes } from '../../routes.ts'
import { RouteMap } from '../../ui/public/route-map.tsx'
import {
  watchUnits,
  colours,
  labelColours,
  duration,
  distanceValue,
  distanceUnit,
  height,
  heightUnit,
  day,
  time,
  type ActivitySummary,
} from './format.ts'
import { track } from './interactions.ts'
import type { ClientEvent } from '../../analytics.ts'
import { sportLabel } from '../../data/sports.ts'

const localSport = (value: string) => t(sportLabel(value))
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
  if (part >= 0) return t('Overlaps with Part {0}.', part + 1)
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
                <strong>{t('Break')}</strong>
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
            ? t('Recorded without GPS. The FIT file keeps the recorded times and distances.')
            : t('Choose both recordings to see the timeline.')}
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
  watchUnits(handle)
  let selected = new Set<number>(),
    query = '',
    pending = false,
    selectionError = ''
  if (!handle.props.connected)
    selected = new Set(handle.props.activities.slice(0, 2).map((r) => r.id))
  handle.queueTask(() => {
    if (!handle.props.connected) return
    void restoreSelection(
      handle.props.activities,
      handle.signal,
      () => selected,
      (value) => {
        if (!selected.size && !pending && !loading && !date && page === handle.props.page) {
          selected = value
          handle.update()
        }
      },
    )
  })
  const counted = new Set<ClientEvent>()
  function once(event: ClientEvent) {
    if (!handle.props.connected || handle.props.example || counted.has(event)) return
    counted.add(event)
    track(event)
  }
  let searchTimer: ReturnType<typeof setTimeout> | undefined
  function matches(r: ActivitySummary) {
    return (r.name + ' ' + day(r.start) + ' ' + localSport(r.sport))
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
  let { activities, page, hasMore } = handle.props
  let date = '',
    loading = false,
    extra: ActivitySummary[] = []
  const rows = () => (handle.props.example ? handle.props.activities : [...extra, ...activities])
  async function load(next: number, day = '') {
    if (loading || pending) return
    loading = true
    selectionError = ''
    handle.update()
    try {
      const params = new URLSearchParams({ page: String(next) })
      if (day) params.set('date', day)
      const response = await fetch(routes.activityPage.href() + '?' + params, {
        headers: { 'X-Stitch-Page': handle.props.csrf },
        signal: handle.signal,
        redirect: 'error',
      })
      if (!response.ok) throw new Error()
      const result: { activities: ActivitySummary[]; hasMore: boolean } = await response.json()
      extra = selectedActivities(selected).filter(
        (a) => !result.activities.some((b) => a.id === b.id),
      )
      activities = result.activities
      page = next
      hasMore = result.hasMore
      date = day
      query = ''
      document.querySelector('.ride-list')?.scrollTo(0, 0)
    } catch {
      selectionError = 'Could not load your activities.'
    } finally {
      loading = false
      if (!handle.signal.aborted) handle.update()
    }
  }
  function selectedActivities(ids: Set<number>) {
    return rows()
      .filter((r) => ids.has(r.id))
      .sort((a, b) => Date.parse(a.startUtc) - Date.parse(b.startUtc))
  }
  function toggle(id: number) {
    if (loading || pending) return
    const selected = currentSelection()
    const activity = rows().find((r) => r.id === id),
      chosen = selectedActivities(selected),
      first = chosen[0],
      conflict = activity && overlapReason(activity, chosen)
    selectionError = ''
    if (selected.has(id)) selected.delete(id)
    else if (!activity || activity.unavailable)
      selectionError = activity?.unavailable ?? t('Activity unavailable.')
    else if (first && first.sport !== activity.sport)
      selectionError = t(
        'Choose {0} activities for this stitch, or deselect them to start another sport.',
        localSport(first.sport),
      )
    else if (conflict) selectionError = conflict
    else if (selected.size < 8) selected.add(id)
    else selectionError = t('Choose up to eight activities at a time.')
    updateSelection(selected)
  }
  return () => {
    const { csrf, connected } = handle.props
    const selected = currentSelection()
    const chosen = selectedActivities(selected)
    const noGpsSample = !connected && rows().every((a) => !a.coordinates.length)
    const selectedSport = chosen[0]?.sport
    const showSportHint =
      selectedSport && activities.some((r) => !r.unavailable && r.sport !== selectedSport)
    const visible = rows().filter((r) => (!extra.includes(r) || selected.has(r.id)) && matches(r))
    const hint = connected ? pairHint(visible, chosen) : []
    const metres = chosen.reduce((n, r) => n + r.distance, 0),
      moving = chosen.reduce((n, r) => n + r.moving, 0)
    return (
      <div class="workspace">
        <section class="activities" aria-labelledby="activities-title">
          <div class="panel-heading">
            <h2 id="activities-title">
              {connected
                ? t('Your Activities')
                : t(
                    'Try it with a sample {0}',
                    localSport(activities[0]?.sport ?? 'Ride').toLocaleLowerCase(),
                  )}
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
                {t('Only')} <strong>{localSport(selectedSport)}</strong>{' '}
                {t('activities can be added. Clear your selection to switch sports.')}
              </>
            ) : (
              t('Choose two to eight activities of the same sport. We’ll put them in order.')
            )}
          </p>
          {connected ? (
            <div class="search">
              <span aria-hidden="true">⌕</span>
              <input
                type="search"
                placeholder={t('Name, date or sport…')}
                aria-label={t('Search activities on this page')}
                value={query}
                mix={on('input', (e) => {
                  query = e.currentTarget.value
                  clearTimeout(searchTimer)
                  if (query.trim())
                    searchTimer = setTimeout(() => {
                      if (!handle.signal.aborted && !rows().some(matches))
                        once('selection_empty_search')
                    }, 500)
                  handle.update()
                })}
              />
              {loading ? (
                <span class="spinner" />
              ) : date ? (
                <button
                  class="day-clear"
                  type="button"
                  aria-label={t('Clear date')}
                  mix={on('click', () => load(1))}
                >
                  {day(date)} ×
                </button>
              ) : (
                <label class="day-search">
                  <svg
                    viewBox="0 0 24 24"
                    width="19"
                    height="19"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.7"
                    stroke-linecap="round"
                    aria-hidden="true"
                  >
                    <rect x="3" y="5" width="18" height="16" rx="3" />
                    <path d="M7 3v4m10-4v4M3 10h18" />
                  </svg>
                  <input
                    type="date"
                    aria-label={t('Jump to date')}
                    mix={on('change', (e) => {
                      if (e.currentTarget.value) void load(1, e.currentTarget.value)
                    })}
                  />
                </label>
              )}
            </div>
          ) : (
            <div class="demo-note">
              {t('EXAMPLE ACTIVITIES')}{' '}
              <span>{noGpsSample ? t('No GPS') : t('Peak District, UK')}</span>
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
            <div class="ride-list" aria-busy={loading} inert={loading}>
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
                      aria-label={t('Select') + ' ' + r.name}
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
                          {!active && !unavailable && hint.includes(r.id) && (
                            <span
                              class="pair-hint"
                              title={t('Suggested pair')}
                              aria-label={t('Suggested pair')}
                              role="img"
                            >
                              <svg
                                width="15"
                                height="15"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                stroke-width="2"
                                stroke-linecap="round"
                                aria-hidden="true"
                              >
                                <path d="M10 14l4-4M8 11l-2 2a4 4 0 0 0 5.66 5.66L14 16M16 13l2-2a4 4 0 0 0-5.66-5.66L10 8" />
                              </svg>{' '}
                            </span>
                          )}
                          {active ? t('PART') + ' ' + (index + 1) : localSport(r.sport)}
                        </span>
                      </div>
                      <h3>{r.name}</h3>
                      {active && <span class="activity-sport">{localSport(r.sport)}</span>}
                      <p>
                        <span>
                          {distanceValue(r.distance)} <small>{distanceUnit()}</small>
                        </span>
                        <span>{duration(r.moving)}</span>
                        {!noGpsSample && (
                          <span>
                            {height(r.elevation)} <small>{heightUnit()} ↗</small>
                          </span>
                        )}
                      </p>
                      {reason && (
                        <p class="activity-reason" id={`activity-${r.id}-reason`}>
                          {t(reason)}
                        </p>
                      )}
                    </div>
                  </label>
                )
              })}
              {!visible.length && (
                <div class="list-empty">
                  <h3>
                    {activities.length ? t('No matching activities') : t('No activities here yet')}
                  </h3>
                  <p>
                    {activities.length
                      ? t('Try a different name, date, or sport.')
                      : t('Try another page or record an activity in Strava.')}
                  </p>
                </div>
              )}
            </div>
            {connected && (page > 1 || hasMore) && (
              <div class="pagination">
                {page > 1 ? (
                  <button
                    type="button"
                    disabled={loading || pending}
                    mix={on('click', () => load(page - 1, date))}
                  >
                    {t('← Newer')}
                  </button>
                ) : (
                  <span />
                )}
                <span>
                  {t('Page')} {page}
                </span>
                {hasMore ? (
                  <button
                    type="button"
                    disabled={loading || pending}
                    mix={on('click', () => load(page + 1, date))}
                  >
                    {t('Older →')}
                  </button>
                ) : (
                  <span />
                )}
              </div>
            )}
            <div class="selection-footer">
              <div class="selection-controls">
                <span class="selected-caption" aria-live="polite">
                  {selected.size === 1
                    ? t('1 activity selected')
                    : t('{0} activities selected', selected.size)}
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
                    {t('Clear selection')}
                  </button>
                )}
              </div>
              {selectionError && <p role="alert">{t(selectionError)}</p>}
              {connected ? null : handle.props.example ? (
                <button
                  class="button button-dark wide"
                  data-funnel="example_review_click"
                  data-funnel-placement="example"
                  type="button"
                  disabled={selected.size < 2}
                  mix={on('click', (event) => handle.props.example?.onPreview(event))}
                >
                  {t('Review this join')} <span aria-hidden="true">→</span>
                </button>
              ) : (
                <a
                  class={'button button-dark wide' + (selected.size < 2 ? ' disabled' : '')}
                  data-funnel="example_click"
                  data-funnel-placement="home"
                  href={selected.size >= 2 ? routes.demo.href() : undefined}
                  aria-disabled={selected.size < 2}
                >
                  {t('Preview this example')} <span>→</span>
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
              disabled={selected.size < 2 || pending || loading}
            >
              {pending ? (
                <>
                  <span class="spinner" /> {t('Reading your activities…')}
                </>
              ) : (
                <>
                  {t('Preview stitched activity')} <span>→</span>
                </>
              )}
            </button>
          </div>
        )}
        <section class="visual-panel" aria-label={t('Your selected activities')}>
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
                {distanceValue(metres)}
                <small> {distanceUnit()}</small>
              </strong>
              <span>{t('Combined distance')}</span>
            </div>
            <div class="summary-number">
              <strong>{duration(moving)}</strong>
              <span>{t('Moving time')}</span>
            </div>
          </div>
          {(!connected || chosen.length > 0) && (
            <div class="route-legend">
              {chosen.map((r, i) => (
                <span key={r.id}>
                  <i style={{ background: colours[i] }} />
                  {t('Part')} {i + 1}
                </span>
              ))}
              {!connected && (
                <span class="legend-note">{t('Illustrative sample · no account needed')}</span>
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
    return () => (
      <WorkspaceContent
        key={handle.props.csrf + ':' + handle.props.page + ':' + handle.props.connected}
        {...handle.props}
      />
    )
  },
)
