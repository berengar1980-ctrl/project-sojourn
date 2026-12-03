import type { WorldPoint } from '../core/world-types';
import { planPointRouteAsync, type LocalSpaceService } from '../systems/local-space';
import { workPointFromDirection } from '../systems/local-space/local-space-work-geometry';

export type FieldApproachResult = 'started' | 'blocked' | 'stale';

/** Shared safe approach for contact actions. Manual risky navigation remains separate. */
export async function startFieldApproach(
  space: LocalSpaceService,
  center: WorldPoint,
  range: number,
  isCurrent: () => boolean
): Promise<FieldApproachResult> {
  const position = space.getSnapshot().instance.ship.position;
  const point = workPointFromDirection(center, 0, range, {
    x: position.x - center.x,
    y: position.y - center.y,
  });
  const plan = await planPointRouteAsync(space.getPointRouteOptions(point));
  if (!isCurrent()) return 'stale';
  if (plan.compromised || plan.route.length < 2) return 'blocked';
  space.startNavigation(plan.route[plan.route.length - 1]!, plan.route);
  return 'started';
}
