import type { WorldPoint } from '../../core/world-types';
import {
  clampedSegmentProjection,
  distance,
  routeCornerRequiresStop,
  routeEntrySpeedLimit,
  routeLateralSpeed,
  routeShouldStrafe,
  restToRestSeconds,
  ROUTE_ACCELERATION_MARGIN,
  type RouteSpeedProfile,
} from '../../core/field-geometry';
import type { ShipFlightBounds, ShipFlightPerformance } from '../../core/ship-flight-physics';

export interface RouteMotionOptions {
  readonly cruiseSpeed: number;
  readonly deltaSeconds: number;
  readonly brakeAtFinalWaypoint: boolean;
  readonly allowReverseCorrection: boolean;
  readonly turnRateMultiplier: number;
  readonly performance: ShipFlightPerformance | undefined;
  readonly bounds: ShipFlightBounds | undefined;
}

export function routeSpeedProfile(
  options: RouteMotionOptions,
  defaultTurnRate: number
): RouteSpeedProfile {
  return {
    cruiseSpeed: options.cruiseSpeed,
    acceleration: options.performance?.accelerationMetersPerSecond2 ?? 30,
    turnRate:
      options.performance?.turnRateRadiansPerSecond ?? defaultTurnRate * options.turnRateMultiplier,
    brakeAtEnd: options.brakeAtFinalWaypoint,
  };
}

export function routePerformance(
  options: RouteMotionOptions,
  profile: RouteSpeedProfile,
  speed: number
): ShipFlightPerformance {
  const performance: ShipFlightPerformance = options.performance ?? {
    combatSpeed: profile.cruiseSpeed,
    turnRateRadiansPerSecond: profile.turnRate,
    accelerationMetersPerSecond2: profile.acceleration,
  };
  if (speed >= profile.cruiseSpeed) return performance;
  return { ...performance, maneuver: { ...performance.maneuver, boostActive: false } };
}

/** Select translation only when the current navigation policy allows it. */
export function routeTranslation(
  position: WorldPoint,
  waypoint: WorldPoint,
  omni: boolean,
  constrained: boolean,
  terminal: boolean,
  headingError: number
): { translation?: WorldPoint } {
  if (!omni && !constrained && !(terminal && Math.abs(headingError) > 0.35)) return {};
  const dx = waypoint.x - position.x;
  const dy = waypoint.y - position.y;
  const magnitude = Math.hypot(dx, dy);
  const translation = magnitude > 0 ? { x: dx / magnitude, y: dy / magnitude } : { x: 0, y: 0 };
  return { translation };
}

/** A small sampled curve and a long straight leg need different capture distances. */
export function routeCornerCapture(
  route: readonly WorldPoint[],
  index: number,
  normalCapture: number,
  minimum = 4,
  maximum = 12
): number {
  const corner = route[index]!;
  const previous = route[index - 1];
  const next = route[index + 1];
  if (!previous || !next) return normalCapture;
  const length = Math.min(distance(previous, corner), distance(corner, next));
  return Math.min(normalCapture, maximum, Math.max(minimum, length * 0.25));
}

export function routeEntryLimitedSpeed(
  ship: { position: WorldPoint; velocity: WorldPoint; headingRadians: number },
  waypoint: WorldPoint,
  index: number,
  speed: number,
  profile: RouteSpeedProfile,
  options: RouteMotionOptions,
  escape: boolean
): number {
  const realPerformance = Number.isFinite(options.performance?.accelerationMetersPerSecond2);
  const useEntryLimit =
    realPerformance &&
    !escape &&
    index <= 1 &&
    !options.performance?.omnidirectional &&
    profile.brakeAtEnd;
  if (!useEntryLimit) return speed;
  return routeEntrySpeedLimit(
    ship.position,
    waypoint,
    {
      velocity: ship.velocity,
      headingRadians: ship.headingRadians,
      acceleration: profile.acceleration,
      turnRate: profile.turnRate,
    },
    speed
  );
}

/** A physical look-ahead along the committed leg reduces corner cutting and cross-track drift. */
export function routeGuidancePoint(
  ship: { position: WorldPoint; velocity: WorldPoint },
  route: readonly WorldPoint[],
  index: number,
  waypoint: WorldPoint,
  followLeg: boolean
): WorldPoint {
  const origin = route[index - 1];
  if (!followLeg || !origin) return waypoint;
  const dx = waypoint.x - origin.x;
  const dy = waypoint.y - origin.y;
  const length = Math.hypot(dx, dy);
  if (length < 1) return waypoint;
  const along = clampedSegmentProjection(ship.position, origin, dx, dy, length ** 2);
  const speed = Math.hypot(ship.velocity.x, ship.velocity.y);
  const lookahead = Math.max(8, Math.min(28, speed * 0.4));
  const projected = { x: origin.x + dx * along, y: origin.y + dy * along };
  return pointAheadOnRoute(route, index, projected, lookahead);
}

function pointAheadOnRoute(
  route: readonly WorldPoint[],
  index: number,
  origin: WorldPoint,
  remaining: number
): WorldPoint {
  for (let cursor = index; cursor < route.length; cursor += 1) {
    const target = route[cursor]!;
    const length = distance(origin, target);
    if (remaining <= length && length > 0) {
      const ratio = remaining / length;
      return {
        x: origin.x + (target.x - origin.x) * ratio,
        y: origin.y + (target.y - origin.y) * ratio,
      };
    }
    if (routeCornerRequiresStop(route, cursor)) return target;
    remaining -= length;
    origin = target;
  }
  return route[route.length - 1] ?? origin;
}

/** A short direct destination can be reached with RCS without turning the hull. */
function directRcsArrival(
  ship: { velocity: WorldPoint; headingRadians: number },
  route: readonly WorldPoint[],
  index: number,
  profile: RouteSpeedProfile
): boolean {
  if (!profile.brakeAtEnd || route.length !== 2 || index !== 1) return false;
  const start = route[0]!;
  const end = route[1]!;
  const length = distance(start, end);
  if (length < 8 || length > 110) return false;
  const leg = Math.atan2(end.y - start.y, end.x - start.x);
  const angle = Math.acos(Math.max(-1, Math.min(1, Math.cos(leg - ship.headingRadians))));
  if (angle < 0.65 || angle > 1.8) return false;
  const cross = Math.cos(leg) * ship.velocity.y - Math.sin(leg) * ship.velocity.x;
  const lateralSpeed = routeLateralSpeed(profile.cruiseSpeed);
  if (Math.abs(cross) > 3 || Math.hypot(ship.velocity.x, ship.velocity.y) > lateralSpeed + 1)
    return false;
  const lateral = restToRestSeconds(
    length,
    lateralSpeed,
    profile.acceleration * ROUTE_ACCELERATION_MARGIN
  );
  const turn = angle / Math.max(0.1, profile.turnRate);
  const forward = restToRestSeconds(length, profile.cruiseSpeed, profile.acceleration) + turn;
  return lateral <= forward;
}

export function routeUsesLateralManeuver(
  ship: { velocity: WorldPoint; headingRadians: number },
  route: readonly WorldPoint[],
  index: number,
  profile: RouteSpeedProfile,
  options: RouteMotionOptions,
  escape: boolean
): boolean {
  if (escape || options.performance?.omnidirectional) return false;
  if (routeShouldStrafe(ship, route, index, profile)) return true;
  return !!options.performance && directRcsArrival(ship, route, index, profile);
}
