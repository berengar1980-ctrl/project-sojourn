import type { WorldPoint } from '../../core/world-types';
import type { PhysicalShipState } from '../../core/physical-ship-state';
import { ensurePhysicalShipVelocity } from '../../core/physical-ship-state';
import type { ShipFlightBounds, ShipFlightPerformance } from '../../core/ship-flight-physics';
import {
  distance,
  routeMotionInputs,
  routeGoalMoved,
  routePhysicalSpeed,
  routePredictionSeconds,
} from '../../core/field-geometry';
import { fieldExitReached } from '../../core/local-space-exit';
import { advanceAutopilotRoute } from '../local-space/local-space-autopilot';
import {
  fieldRouteTarget,
  type FieldRouteState,
  type RouteGoalOptions,
} from './field-route-lifecycle';
import {
  beginTrafficLeg,
  completeTrafficEscape,
  endTrafficLeg,
  noteTrafficProgress,
  registeredTrafficFlightBounds,
  trafficEscapeWaypoint,
} from './field-traffic-priority';
import type { FieldRouteObstacle } from '../../core/field-traffic-types';

export type { FieldRouteObstacle } from '../../core/field-traffic-types';
export { fieldRouteTarget, type FieldRouteState } from './field-route-lifecycle';

export interface FieldRouteShip extends PhysicalShipState {
  readonly speed: number;
  routeState?: FieldRouteState;
}

export function moveFieldShip(
  ship: FieldRouteShip,
  target: WorldPoint,
  speed: number,
  dt: number,
  obstacles: readonly FieldRouteObstacle[],
  clearance: number,
  performance?: ShipFlightPerformance,
  bounds?: ShipFlightBounds,
  goal: RouteGoalOptions = {}
): boolean {
  ensurePhysicalShipVelocity(ship);
  bounds ??= registeredTrafficFlightBounds(ship);
  if (goal.radius && fieldExitReached(ship.position, target, goal.radius)) {
    delete ship.routeState;
    endTrafficLeg(ship);
    return true;
  }
  beginTrafficLeg(ship, workerProgressTarget(ship, target, performance));
  const escape = trafficEscapeWaypoint(ship, obstacles, clearance, bounds);
  const waypoint =
    escape === undefined
      ? fieldRouteTarget(ship, target, obstacles, clearance, bounds, {
          predictionSeconds: routePredictionSeconds(
            routePhysicalSpeed(ship),
            performance?.accelerationMetersPerSecond2 ?? 30
          ),
          ...workerRouteMotion(ship, speed, performance),
          ...goal,
          ...(performance?.omnidirectional ? {} : { advanceWaypoints: false }),
          owner: ship,
          deltaSeconds: dt,
        })
      : escape;
  if (!waypoint) {
    advanceAutopilotRoute(ship, [], 0, speed, dt, true, true, 1, undefined, performance, bounds);
    noteTrafficProgress(ship, dt, true);
    return false;
  }
  const route = ship.routeState;
  const points = escape ? [waypoint] : route!.points;
  const index = escape ? 0 : route!.index;
  const result = advanceAutopilotRoute(
    ship,
    points,
    index,
    speed,
    dt,
    true,
    true,
    1,
    { obstacles, clearance, manageLeg: false },
    performance ?? {
      combatSpeed: Math.max(0, speed),
      turnRateRadiansPerSecond: 1.15,
      accelerationMetersPerSecond2: 30,
    },
    bounds
  );
  if (escape) {
    if (result.completed) {
      completeTrafficEscape(ship);
      delete ship.routeState;
    }
    return false;
  }
  route!.index = result.nextIndex;
  if (goal.radius && fieldExitReached(ship.position, target, goal.radius)) {
    delete ship.routeState;
    endTrafficLeg(ship);
    return true;
  }
  if (!result.completed) return false;
  delete ship.routeState;
  endTrafficLeg(ship);
  return distance(ship.position, target) <= 2 && Math.hypot(ship.velocity.x, ship.velocity.y) <= 2;
}

function workerRouteMotion(
  ship: FieldRouteShip,
  speed: number,
  performance?: ShipFlightPerformance
) {
  if (!hasWorkerMotion(performance)) return {};
  return routeMotionInputs(
    ship,
    performance.accelerationMetersPerSecond2,
    performance.turnRateRadiansPerSecond,
    speed
  );
}

function workerProgressTarget(
  ship: FieldRouteShip,
  target: WorldPoint,
  performance?: ShipFlightPerformance
): WorldPoint {
  const route = ship.routeState;
  if (!hasWorkerMotion(performance) || !route || routeGoalMoved(route.target, target))
    return target;
  return route.points[route.index] ?? target;
}

function hasWorkerMotion(
  performance?: ShipFlightPerformance
): performance is ShipFlightPerformance {
  return (
    !!performance &&
    !performance.omnidirectional &&
    Number.isFinite(performance.accelerationMetersPerSecond2) &&
    Number.isFinite(performance.turnRateRadiansPerSecond)
  );
}
