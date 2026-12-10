import type { WorldPoint } from '../../core/world-types';
import type { PhysicalShipState } from '../../core/physical-ship-state';
import { ensurePhysicalShipVelocity } from '../../core/physical-ship-state';
import type { ShipFlightBounds, ShipFlightPerformance } from '../../core/ship-flight-physics';
import { distance, routeGoalMoved } from '../../core/field-geometry';
import { fieldExitReached } from '../../core/local-space-exit';
import { InertialNavigationRuntime } from './inertial-navigation-runtime';
import { currentBackgroundPlanningBudget } from './inertial-planning-budget';
import { measurePerformance } from '../../core/performance-diagnostics';
import type { FieldRouteState, RouteGoalOptions } from './field-route-lifecycle';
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

const fieldCommandClocks = new WeakMap<FieldRouteShip, InertialNavigationRuntime>();

function fieldCommandClock(ship: FieldRouteShip): InertialNavigationRuntime {
  let runtime = fieldCommandClocks.get(ship);
  if (!runtime) {
    runtime = new InertialNavigationRuntime();
    fieldCommandClocks.set(ship, runtime);
  }
  return runtime;
}

function finishFieldOrder(ship: FieldRouteShip): true {
  delete ship.routeState;
  fieldCommandClocks.delete(ship);
  endTrafficLeg(ship);
  return true;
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
    return finishFieldOrder(ship);
  }
  beginTrafficLeg(ship, target);
  const escape = trafficEscapeWaypoint(ship, obstacles, clearance, bounds);
  const runtime = fieldCommandClock(ship);
  const old = ship.routeState?.target;
  if (!old || routeGoalMoved(old, target)) runtime.reset();
  const destination = escape ?? target;
  const before = { ...ship.position };
  const budget = currentBackgroundPlanningBudget();
  const points = measurePerformance('sim.field.inertial-advance', () =>
    runtime.advance(
      {
        ship,
        target: destination,
        performance: performance ?? {
          combatSpeed: Math.max(0, speed),
          turnRateRadiansPerSecond: 1.15,
          accelerationMetersPerSecond2: 30,
        },
        obstacles,
        clearance,
        adaptiveSearch: true,
        ...(budget ? { backgroundSearch: true } : {}),
        ...(bounds ? { bounds } : {}),
      },
      dt,
      budget
    )
  );
  // Keep the existing saved target contract; forecast samples are presentation only.
  ship.routeState = { target: { ...target }, points, index: 1 };
  noteTrafficProgress(ship, dt, distance(before, ship.position) < 0.01);
  const stopped = Math.hypot(ship.velocity.x, ship.velocity.y) <= 0.1;
  if (escape && distance(ship.position, escape) <= 0.5 && stopped) {
    completeTrafficEscape(ship);
    runtime.reset();
    return false;
  }
  if (goal.radius && fieldExitReached(ship.position, target, goal.radius)) {
    return finishFieldOrder(ship);
  }
  if (!escape && distance(ship.position, target) <= 0.5 && stopped) return finishFieldOrder(ship);
  return false;
}
