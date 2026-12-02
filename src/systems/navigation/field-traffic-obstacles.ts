import type { ShipDefinition } from '../../core/ship-types';
import type { WorldPoint } from '../../core/world-types';
import {
  contactCandidate,
  fieldRouteLegClear,
  pointToSegmentDistanceSquared,
  squaredDistance,
} from '../../core/field-geometry';
import { shipShieldFootprint } from '../../core/ship-contact-geometry';
import type { FieldRouteObstacle } from '../../core/field-traffic-types';
import { DRONE_SHIELD_RADIUS_METERS, SECURITY_DRONE_SHIP_ID } from '../../core/security-drone';
import { trafficIntent, yieldsToTraffic } from './field-traffic-priority';
import {
  fieldRouteTarget,
  trafficDestinationOccupied,
  type FieldRouteState,
} from './field-route-lifecycle';
import { localAsteroidContactRadius } from '../local-space/local-asteroid-footprint';
import { routeObstacleVelocity } from '../local-space/local-space-route-flanks';

export { trafficDestinationOccupied, trafficPlanningObstacles } from './field-route-lifecycle';
import {
  type PointRoutePlanningOptions,
  type RouteObstacle,
} from '../local-space/local-space-navigation';

/** Navigation only. The real ship remains owned by its normal physics service. */
export function shipTrafficObstacle(
  id: string,
  ship: ShipDefinition,
  pose: {
    readonly position: WorldPoint;
    readonly headingRadians: number;
    readonly velocity?: WorldPoint;
  }
): FieldRouteObstacle {
  return {
    id,
    ...(ship.id === SECURITY_DRONE_SHIP_ID
      ? { position: pose.position, radius: DRONE_SHIELD_RADIUS_METERS }
      : shipShieldFootprint(ship, pose.position, pose.headingRadians)),
    velocity: { ...(pose.velocity ?? { x: 0, y: 0 }) },
    intent: trafficIntent(pose, id),
  };
}

/** Only geometry enters the route graph; traffic never masquerades as a physics body. */
export function trafficRouteBodies(obstacles: readonly FieldRouteObstacle[]): RouteObstacle[] {
  return obstacles.map((obstacle) => ({
    id: 'traffic:' + obstacle.id,
    position: { ...obstacle.position },
    radius: obstacle.radius,
    routeBlocking: true,
    ...(obstacle.velocity
      ? { velocity: { x: obstacle.velocity.x ?? 0, y: obstacle.velocity.y ?? 0 } }
      : {}),
  }));
}

export type FieldTrafficProvider = (excludedId: string) => readonly FieldRouteObstacle[];

// Field instances are authoritative. Providers read live poses and never own physics.
const providers = new WeakMap<object, FieldTrafficProvider>();

export function bindFieldTraffic(field: object, provider: FieldTrafficProvider): void {
  providers.set(field, provider);
}

export function fieldTrafficProvider(field: object): FieldTrafficProvider | undefined {
  return providers.get(field);
}

export function fieldTrafficObstacles(
  field: object,
  excludedId: string
): readonly FieldRouteObstacle[] {
  return providers.get(field)?.(excludedId) ?? [];
}

const origin = { x: 0, y: 0 };
const TRAFFIC_LOOKAHEAD_SECONDS = 0.75;

function relativeMotionClear(
  start: WorldPoint,
  displacement: WorldPoint,
  velocity: WorldPoint,
  seconds: number,
  radius: number
): boolean {
  const dx = displacement.x - velocity.x * seconds;
  const dy = displacement.y - velocity.y * seconds;
  const gapSquared = start.x * start.x + start.y * start.y;
  if (gapSquared < radius * radius) {
    // Permit an existing contact to separate, but not a deeper penetration.
    return start.x * dx + start.y * dy >= 0;
  }
  const end = { x: start.x + dx, y: start.y + dy };
  return pointToSegmentDistanceSquared(origin, start, end) >= radius * radius;
}

function trafficContactAllowsStep(
  from: WorldPoint,
  to: WorldPoint,
  seconds: number,
  clearance: number,
  obstacle: FieldRouteObstacle,
  yieldRequired: boolean
): boolean {
  const velocity = obstacle.velocity ?? origin;
  const start = { x: from.x - obstacle.position.x, y: from.y - obstacle.position.y };
  const displacement = { x: to.x - from.x, y: to.y - from.y };
  const radius = obstacle.radius + clearance;
  const horizon = Math.max(seconds, TRAFFIC_LOOKAHEAD_SECONDS);
  // Cheap conservative broad phase; never project distant ships.
  const reach =
    radius +
    Math.hypot(displacement.x, displacement.y) * (horizon / seconds) +
    Math.hypot(velocity.x, velocity.y) * horizon;
  if (!contactCandidate(start.x, start.y, reach)) return true;
  if (!relativeMotionClear(start, displacement, velocity, seconds, radius)) return false;
  if (!yieldRequired || (velocity.x === 0 && velocity.y === 0)) return true;
  const projected = {
    x: displacement.x * (horizon / seconds),
    y: displacement.y * (horizon / seconds),
  };
  // Yield to crossing traffic only when waiting is safer than continuing.
  // Head-on encounters still use the normal geometric detour planner.
  return (
    relativeMotionClear(start, projected, velocity, horizon, radius) ||
    !relativeMotionClear(start, origin, velocity, horizon, radius)
  );
}

/** Keep the existing route while yielding; never move a second physics body. */
export function trafficStepClear(
  from: WorldPoint,
  to: WorldPoint,
  seconds: number,
  obstacles: readonly FieldRouteObstacle[],
  clearance: number,
  pose?: Parameters<typeof yieldsToTraffic>[0]
): boolean {
  if (seconds <= 0) return true;
  return obstacles.every((obstacle) =>
    trafficContactAllowsStep(
      from,
      to,
      seconds,
      clearance,
      obstacle,
      !pose || yieldsToTraffic(pose, obstacle, clearance)
    )
  );
}

function stationaryTrafficBlocksLeg(
  start: WorldPoint,
  target: WorldPoint,
  obstacle: FieldRouteObstacle,
  clearance: number
): boolean {
  if (obstacle.velocity && Math.hypot(obstacle.velocity.x, obstacle.velocity.y) >= 1)
    return false;
  const radiusSquared = (obstacle.radius + clearance) ** 2;
  // Let the existing collision solver and route step handle separation.
  if (squaredDistance(start, obstacle.position) < radiusSquared) return false;
  return !fieldRouteLegClear(start, target, obstacle, clearance);
}

/** Replan only for a stationary obstruction of the next leg, not passing traffic. */
export function reviewFieldTrafficRoute(
  options: Omit<PointRoutePlanningOptions, 'target'>,
  route: readonly WorldPoint[],
  index: number,
  obstacles: readonly FieldRouteObstacle[],
  destination = route[route.length - 1],
  forceRecovery = false
): { readonly route: readonly WorldPoint[]; readonly index: number } {
  if (!destination) return { route, index };
  const waypoint = route[index];
  const rocks = options.asteroids
    .filter((rock) => rock.routeBlocking)
    .map((rock) => ({
      id: rock.id,
      position: rock.position,
      radius: localAsteroidContactRadius(rock),
      velocity: routeObstacleVelocity(rock) ?? origin,
    }));
  const blockers = [...rocks, ...obstacles];
  const blocked =
    forceRecovery ||
    !waypoint ||
    blockers.some((obstacle) =>
      stationaryTrafficBlocksLeg(options.start, waypoint, obstacle, options.clearance)
    );
  // A completed route remains completed; only an empty route is a pending retry.
  if (!forceRecovery && route.length && index >= route.length) return { route, index };
  if (!blocked || trafficDestinationOccupied(destination, obstacles, options.clearance))
    return { route, index };
  const pose: { position: WorldPoint; speed: number; routeState?: FieldRouteState } = {
    position: options.start,
    speed: 0,
  };
  fieldRouteTarget(pose, destination, blockers, options.clearance, 'grid', {
    left: 0,
    top: 0,
    right: options.width,
    bottom: options.height,
  });
  return pose.routeState
    ? { route: pose.routeState.points, index: pose.routeState.index }
    : { route: [], index: 0 };
}
