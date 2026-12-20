import { unavailableReason } from '../../data/sports.ts'
import { decodePolyline, type ActivitySummary } from '../public/format.ts'
import { hasPosition, type Activity, type Recording } from './merge.ts'

export function activitySummary(r: Activity): ActivitySummary {
  return {
    id: r.id,
    name: r.name,
    start: r.start_date_local ?? r.start_date,
    startUtc: r.start_date,
    elapsed: r.elapsed_time,
    distance: r.distance,
    moving: r.moving_time,
    elevation: r.total_elevation_gain,
    sport: r.sport_type,
    unavailable: unavailableReason(r),
    coordinates: decodePolyline(r.map?.summary_polyline ?? ''),
  }
}
export function routeCoordinates(r: Recording) {
  return r.points
    .filter(hasPosition)
    .filter(
      (_p, i) =>
        i % Math.max(1, Math.floor(r.points.length / 1200)) === 0 || i === r.points.length - 1,
    )
    .map((p) => [p.lat, p.lon] as [number, number])
}
