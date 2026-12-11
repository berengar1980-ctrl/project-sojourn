import type { WorldPoint } from '../../core/world-types';
import type { FieldRouteObstacle } from '../../core/field-traffic-types';
import type { ShipFlightBounds, ShipFlightPerformance } from '../../core/ship-flight-physics';
import type { PhysicalShipState } from '../../core/physical-ship-state';
import { distance } from '../../core/field-geometry';
import { fieldExitReached } from '../../core/local-space-exit';
import {
  fieldRouteTarget,
  type FieldRouteState,
  type RouteGoalOptions,
} from './field-route-lifecycle';
import { trafficStepClear } from './field-traffic-obstacles';

interface AbstractShip extends PhysicalShipState {
  readonly speed: number;
  routeState?: FieldRouteState;
}

interface AbstractFieldOrder {
  readonly ship: AbstractShip;
  readonly target: WorldPoint;
  readonly seconds: number;
  readonly cruiseSpeed: number;
  readonly obstacles: readonly FieldRouteObstacle[];
  readonly clearance: number;
  readonly performance?: ShipFlightPerformance;
  readonly bounds?: ShipFlightBounds;
  readonly goal: RouteGoalOptions;
}

function stopAbstractShip(ship: AbstractShip): void {
  ship.velocity.x = 0;
  ship.velocity.y = 0;
  ship.turnRateRadiansPerSecond = 0;
  ship.angularThrust = 0;
  ship.lateralThrust = 0;
  ship.longitudinalThrust = 0;
  delete ship.cruiseThrust;
  delete ship.rcsOnly;
}

function stepToward(order: AbstractFieldOrder, waypoint: WorldPoint): boolean {
  const { ship, seconds, cruiseSpeed, obstacles, clearance, performance } = order;
  const gap = distance(ship.position, waypoint);
  if (gap <= 0.001) return true;
  const acceleration = Math.max(0.01, performance?.accelerationMetersPerSecond2 ?? 30);
  const speed = Math.min(
    Math.max(0, Math.min(cruiseSpeed, performance?.combatSpeed ?? cruiseSpeed)),
    Math.hypot(ship.velocity.x, ship.velocity.y) + acceleration * seconds,
    Math.sqrt(2 * acceleration * gap)
  );
  const travel = Math.min(gap, speed * seconds);
  const dx = (waypoint.x - ship.position.x) / gap;
  const dy = (waypoint.y - ship.position.y) / gap;
  const next = { x: ship.position.x + dx * travel, y: ship.position.y + dy * travel };
  if (!trafficStepClear(ship.position, next, seconds, obstacles, clearance, ship)) {
    stopAbstractShip(ship);
    return false;
  }
  ship.position.x = next.x;
  ship.position.y = next.y;
  ship.velocity.x = dx * speed;
  ship.velocity.y = dy * speed;
  if (!performance?.omnidirectional) ship.headingRadians = Math.atan2(dy, dx);
  ship.turnRateRadiansPerSecond = 0;
  ship.angularThrust = 0;
  ship.lateralThrust = 0;
  ship.longitudinalThrust = 0;
  delete ship.cruiseThrust;
  delete ship.rcsOnly;
  return travel >= gap - 0.001;
}

/** Cheap time/distance progression over the existing clearance route.
 * The real actor is updated in place. No maneuver forecasts, combat state,
 * resource extraction or independent clock live here.
 */
export function advanceAbstractFieldOrder(order: AbstractFieldOrder): boolean {
  const { ship, target, seconds, obstacles, clearance, bounds, goal } = order;
  if (!Number.isFinite(seconds) || seconds <= 0) return false;
  const waypoint = fieldRouteTarget(ship, target, obstacles, clearance, bounds, {
    ...goal,
    deltaSeconds: seconds,
    advanceWaypoints: false,
  });
  if (!waypoint) {
    stopAbstractShip(ship);
    return false;
  }
  const reached = stepToward(order, waypoint);
  const route = ship.routeState;
  if (goal.radius && fieldExitReached(ship.position, target, goal.radius)) return true;
  if (!reached || !route) return false;
  if (route.index < route.points.length - 1) {
    route.index++;
    return false;
  }
  stopAbstractShip(ship);
  if (distance(ship.position, target) <= 0.5) return true;
  // The target may have drifted less than the route refresh threshold.
  // Force a new clearance-checked final leg instead of waiting at an old endpoint.
  delete ship.routeState;
  return false;
}
