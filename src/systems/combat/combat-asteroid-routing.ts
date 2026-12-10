import {
  fieldRouteLegClear,
  routeMotionInputs,
  routeCornerRequiresStop,
  routeWaypointCaptureRadius,
  routePredictionSeconds,
  routeShouldStrafe,
  type RouteSpeedProfile,
} from '../../core/field-geometry';
import { shipFlightBounds, type ShipFlightBounds } from '../../core/ship-flight-physics';
import { isUncrewedDrone } from '../../core/security-drone';
import {
  fieldRouteTarget,
  type FieldRouteObstacle,
  type FieldRouteState,
} from '../navigation/field-ship-routing';
import {
  beginTrafficLeg,
  endTrafficLeg,
  needsTrafficEscape,
  noteTrafficProgress,
  trafficEscapeWaypoint,
} from '../navigation/field-traffic-priority';
import {
  routeCornerCapture,
  routeGuidancePoint,
} from '../local-space/local-space-route-motion-policy';
import { COMBAT_EXIT_RADIUS } from './combat-escape-evaluation';
import type { CombatFlightIntent } from './combat-flight-intent';
import { EDGE_PADDING, DEFAULT_ACCELERATION, DEFAULT_TURN_RATE } from './strategic-combat-geometry';
import type {
  CombatPoint,
  MutableCombatant,
  StrategicCombatArenaOptions,
} from './strategic-combat-types';

export function routeObstacles(arena: StrategicCombatArenaOptions): FieldRouteObstacle[] {
  const bodies = new Map((arena.asteroids ?? []).map((body) => [body.id, body]));
  return (arena.obstacles ?? []).map((obstacle) => {
    const body = bodies.get(obstacle.id);
    const velocity = body?.velocity ?? obstacle.velocity;
    return {
      id: obstacle.id,
      position: body?.position ?? obstacle.position,
      radius: body?.collisionRadius ?? obstacle.radius,
      ...(velocity ? { velocity } : {}),
    };
  });
}

interface CombatRoutePose {
  position: CombatPoint;
  speed: number;
  velocity: CombatPoint;
  routeState?: FieldRouteState;
}

function routePose(ship: MutableCombatant, speed: number): CombatRoutePose {
  const remaining = ship.asteroidRoute ?? [];
  const previous = ship.asteroidRouteOrigin ?? ship.position;
  const saved: FieldRouteState | undefined = remaining.length
    ? {
        target: ship.asteroidRouteGoal ?? remaining[remaining.length - 1]!,
        points: [previous, ...remaining],
        index: 1,
      }
    : undefined;
  return {
    position: ship.position,
    speed,
    velocity: ship.velocity,
    ...(saved ? { routeState: saved } : {}),
  };
}

function syncRoutePose(ship: MutableCombatant, route?: FieldRouteState): void {
  ship.asteroidRoute = route ? route.points.slice(route.index) : [];
  if (route) {
    ship.asteroidRouteOrigin = route.points[route.index - 1] ?? ship.position;
    ship.asteroidRouteGoal = route.target;
  } else {
    delete ship.asteroidRouteOrigin;
    delete ship.asteroidRouteGoal;
  }
}

function routeClearance(ship: MutableCombatant): number {
  return (
    Math.max(
      25,
      ship.setup.shieldGeometry?.radiusX ?? 30,
      ship.setup.shieldGeometry?.radiusY ?? 30
    ) + 14
  );
}

function predictRouteThreat(
  ship: MutableCombatant,
  obstacles: readonly FieldRouteObstacle[],
  clearance: number
): boolean {
  const lookahead = {
    x: ship.position.x + ship.velocity.x * 2,
    y: ship.position.y + ship.velocity.y * 2,
  };
  return obstacles.some(
    (rock) => !fieldRouteLegClear(ship.position, lookahead, rock, clearance + 35, 2)
  );
}

function boundedTacticalGoal(target: CombatPoint, bounds: ShipFlightBounds): CombatPoint {
  return {
    x: Math.max(bounds.left, Math.min(bounds.right, target.x)),
    y: Math.max(bounds.top, Math.min(bounds.bottom, target.y)),
  };
}

/** Sample the active detour rather than the enemy's moving destination. */
function monitoredCombatLeg(ship: MutableCombatant, blocked: boolean): CombatPoint | undefined {
  if (blocked || ship.ramApproach || ship.flightPass || ship.tactic === 'flee') return undefined;
  if (isUncrewedDrone(ship.setup.id, ship.setup.shipId)) return undefined;
  return (ship.asteroidRoute?.length ?? 0) > 1 ? ship.asteroidRoute![0] : undefined;
}

function recoverCombatRoute(
  ship: MutableCombatant,
  goal: CombatPoint,
  obstacles: readonly FieldRouteObstacle[],
  clearance: number,
  bounds: ShipFlightBounds,
  dt: number,
  blocked: boolean
): CombatPoint | undefined {
  const leg = monitoredCombatLeg(ship, blocked);
  beginTrafficLeg(ship, leg ?? goal, ship.setup.id);
  // A committed ram already has a failed-charge retry; do not replace its target.
  if (ship.ramApproach) return undefined;
  if (leg && !ship.trafficProgress?.escape && (ship.trafficProgress?.waiting ?? 0) < 4) {
    noteTrafficProgress(ship, dt, false);
    return undefined;
  }
  if (!blocked && !needsTrafficEscape(ship)) return undefined;
  noteTrafficProgress(ship, dt, blocked);
  const escape = trafficEscapeWaypoint(ship, obstacles, clearance, bounds, 18);
  if (!escape) return undefined;
  const dx = escape.x - ship.position.x;
  const dy = escape.y - ship.position.y;
  const length = Math.hypot(dx, dy);
  return length > 0.001 ? { x: dx / length, y: dy / length } : undefined;
}

function headingForRoute(
  ship: MutableCombatant,
  waypoint: CombatPoint,
  goal: CombatPoint,
  blocked: boolean,
  kind?: CombatFlightIntent['kind']
): CombatPoint | null {
  // The direct tactical heading stays eligible for normal boost and aiming.
  if (
    !blocked &&
    ship.asteroidRoute?.length === 1 &&
    waypoint.x === goal.x &&
    waypoint.y === goal.y
  )
    return null;
  const aim = ordinaryCombatNavigation(ship, kind)
    ? tacticalGuidancePoint(ship, waypoint)
    : waypoint;
  const dx = aim.x - ship.position.x;
  const dy = aim.y - ship.position.y;
  const distance = Math.hypot(dx, dy);
  return distance > 0.001 ? { x: dx / distance, y: dy / distance } : { x: 0, y: 0 };
}

/** Ordinary rounded detours use the same look-ahead as civilian flight. */
export function tacticalGuidancePoint(ship: MutableCombatant, waypoint: CombatPoint): CombatPoint {
  const remaining = ship.asteroidRoute;
  if (!remaining || remaining.length < 2 || !ordinaryCombatNavigation(ship)) return waypoint;
  const route = [ship.asteroidRouteOrigin ?? ship.position, ...remaining];
  return routeGuidancePoint(ship, route, 1, waypoint, !routeCornerRequiresStop(route, 1));
}

/** Ordinary tactical routes retain their proven capture/attack behavior. */
export function combatDetourProfile(ship: MutableCombatant): RouteSpeedProfile {
  return {
    cruiseSpeed: Math.max(65, ship.setup.combatSpeed ?? 120),
    acceleration: Math.max(12, ship.setup.accelerationMetersPerSecond2 ?? DEFAULT_ACCELERATION),
    turnRate: Math.max(0.25, ship.setup.turnRateRadiansPerSecond ?? DEFAULT_TURN_RATE),
    brakeAtEnd: false,
    minimumCornerSpeed: 8,
  };
}

/** Recognize the same committed offset for capture and tactical thrust selection. */
export function combatLateralWaypoint(
  ship: MutableCombatant
): { waypoint: CombatPoint; profile: RouteSpeedProfile } | undefined {
  const remaining = ship.asteroidRoute;
  if (!remaining || remaining.length < 2 || ship.ramApproach || ship.flightPass) return undefined;
  if (ship.tactic === 'flee' || isUncrewedDrone(ship.setup.id, ship.setup.shipId)) return undefined;
  const route = [ship.asteroidRouteOrigin ?? ship.position, ...remaining];
  const profile = combatDetourProfile(ship);
  if (!routeShouldStrafe(ship, route, 1, profile)) return undefined;
  return { waypoint: remaining[0]!, profile };
}

export function ordinaryCombatNavigation(
  ship: MutableCombatant,
  kind?: CombatFlightIntent['kind']
): boolean {
  if (isUncrewedDrone(ship.setup.id, ship.setup.shipId)) return false;
  if (ship.tactic === 'flee' || ship.ramApproach || ship.flightPass) return false;
  return kind !== 'ram' && kind !== 'pass' && kind !== 'escape';
}

function combatRouteMotion(ship: MutableCombatant, kind?: CombatFlightIntent['kind']) {
  if (!ordinaryCombatNavigation(ship, kind) || !Number.isFinite(ship.headingRadians)) return {};
  return routeMotionInputs(
    ship,
    ship.setup.accelerationMetersPerSecond2 ?? DEFAULT_ACCELERATION,
    ship.setup.turnRateRadiansPerSecond ?? DEFAULT_TURN_RATE,
    Math.max(65, ship.setup.combatSpeed ?? 120)
  );
}

function combatCaptureLimit(
  ship: MutableCombatant,
  speed: number,
  kind?: CombatFlightIntent['kind']
): number | undefined {
  const remaining = ship.asteroidRoute;
  if (!remaining || remaining.length < 2 || !ordinaryCombatNavigation(ship, kind)) return undefined;
  if (combatLateralWaypoint(ship)) return 4;
  const route = [ship.asteroidRouteOrigin ?? ship.position, ...remaining];
  const sharp = routeCornerRequiresStop(route, 1);
  const sampleLength = Math.hypot(
    remaining[1]!.x - remaining[0]!.x,
    remaining[1]!.y - remaining[0]!.y
  );
  if (!sharp && sampleLength > 25) return undefined;
  const capture = routeWaypointCaptureRadius(speed);
  return routeCornerCapture(route, 1, capture, sharp ? 12 : 4, sharp ? 24 : 12);
}

/** Combat supplies a tactical goal; the field router owns commitment and revalidation. */
export function combatRouteHeading(
  ship: MutableCombatant,
  target: CombatPoint,
  arena: StrategicCombatArenaOptions,
  deltaSeconds: number,
  extraObstacles: readonly FieldRouteObstacle[] = [],
  fallbackRadius = 0,
  intentKind?: CombatFlightIntent['kind']
): CombatPoint | null {
  const obstacles = [...routeObstacles(arena), ...extraObstacles];
  const fleeing = ship.tactic === 'flee';
  const bounds = shipFlightBounds(
    arena.width,
    arena.height,
    arena.useFieldBounds ? 0 : EDGE_PADDING
  );
  const goal = fleeing ? target : boundedTacticalGoal(target, bounds);
  const speed = Math.hypot(ship.velocity.x, ship.velocity.y);
  const predictionSeconds = routePredictionSeconds(
    speed,
    ship.setup.accelerationMetersPerSecond2 ?? 36
  );
  const clearance = routeClearance(ship);
  const immediateThreat = predictRouteThreat(ship, obstacles, clearance);
  const blocked = obstacles.some(
    (rock) => !fieldRouteLegClear(ship.position, goal, rock, clearance, predictionSeconds)
  );
  if (!fleeing && !blocked && !immediateThreat && (ship.asteroidRoute?.length ?? 0) <= 1) {
    endTrafficLeg(ship);
    syncRoutePose(ship);
    return null;
  }

  // Preserve the existing combat checkpoint/telemetry shape. The adapter does
  // not decide which route to take or when to replace its committed waypoint.
  const pose = routePose(ship, speed);
  const capture = combatCaptureLimit(ship, speed, intentKind);
  const waypoint = fieldRouteTarget(pose, goal, obstacles, clearance, bounds, {
    radius: fleeing ? COMBAT_EXIT_RADIUS : 0,
    fallbackRadius,
    predictionSeconds,
    ...combatRouteMotion(ship, intentKind),
    ...(capture === undefined ? {} : { waypointCaptureLimit: capture }),
    owner: ship,
    deltaSeconds,
  });
  syncRoutePose(ship, pose.routeState);
  // An unavailable route is a brake request, never a direct unsafe course.
  const recovery = recoverCombatRoute(
    ship,
    goal,
    obstacles,
    clearance,
    bounds,
    deltaSeconds,
    !waypoint
  );
  if (recovery) return recovery;
  if (!waypoint) return { x: 0, y: 0 };
  return headingForRoute(ship, waypoint, goal, blocked, intentKind);
}
