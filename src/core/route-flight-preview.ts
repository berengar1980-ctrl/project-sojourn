import type { WorldPoint } from './world-types';
import { pointToSegmentDistanceSquared } from './field-geometry';

export interface RouteFlightSample {
  readonly position: WorldPoint;
  readonly velocity: WorldPoint;
  readonly headingRadians: number;
  readonly seconds: number;
  readonly routeIndex: number;
}

export interface RouteFlightPreview {
  readonly samples: readonly RouteFlightSample[];
  readonly completed: boolean;
  readonly contactId?: string;
}

// Presentation only: a replaced route cannot inherit the old forecast.
// The cache never owns waypoints, simulation time or a checkpoint.
const previews = new WeakMap<readonly WorldPoint[], RouteFlightPreview>();

export function rememberRouteFlight(
  route: readonly WorldPoint[],
  preview: RouteFlightPreview | undefined
): readonly WorldPoint[] {
  if (preview?.completed && !preview.contactId) previews.set(route, preview);
  return route;
}

/** Clip a verified trace to the active committed leg; abandon it on significant drift. */
export function remainingFlightPreview(
  route: readonly WorldPoint[],
  position: WorldPoint,
  activeIndex?: number
): readonly WorldPoint[] | undefined {
  const preview = previews.get(route);
  if (!preview) return undefined;
  const samples = preview.samples;
  let best = -1;
  let gap = Infinity;
  for (let index = 1; index < samples.length; index += 1) {
    const start = samples[index - 1]!;
    const end = samples[index]!;
    if (
      activeIndex !== undefined &&
      (start.routeIndex > activeIndex || end.routeIndex < activeIndex)
    )
      continue;
    const distance = pointToSegmentDistanceSquared(position, start.position, end.position);
    if (distance < gap) {
      best = index;
      gap = distance;
    }
  }
  if (best < 0 || gap > 30 ** 2) {
    previews.delete(route);
    return undefined;
  }
  return [position, ...samples.slice(best).map((sample) => sample.position)];
}
