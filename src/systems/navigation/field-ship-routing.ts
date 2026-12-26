import type { WorldPoint } from '../../core/world-types';
import type { PhysicalShipState } from '../../core/physical-ship-state';
import { ensurePhysicalShipVelocity } from '../../core/physical-ship-state';
import {
  brakeShip,
  type ShipFlightBounds,
  type ShipFlightPerformance,
} from '../../core/ship-flight-physics';
import { distance, routeGoalMoved } from '../../core/field-geometry';
import { fieldExitReached } from '../../core/local-space-exit';
import { InertialNavigationRuntime } from './inertial-navigation-runtime';
import { currentFieldSimulationLod } from './field-simulation-lod';
import { advanceAbstractFieldOrder } from './abstract-field-navigation';
import { trafficStepClear } from './field-traffic-obstacles';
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
export { withFieldSimulationLod } from './field-simulation-lod';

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

function tryAbstractFieldOrder(
  ship: FieldRouteShip,
  target: WorldPoint,
  speed: number,
  dt: number,
  obstacles: readonly FieldRouteObstacle[],
  clearance: number,
  goal: RouteGoalOptions,
  performance?: ShipFlightPerformance,
  bounds?: ShipFlightBounds
): boolean | undefined {
  if (
    currentFieldSimulationLod() === 'abstract' &&
    (!performance?.authority ||
      (performance.authority.engineAvailable && performance.authority.powerAvailable))
  ) {
    if (fieldCommandClocks.delete(ship)) delete ship.routeState;
    const before = { ...ship.position };
    const arrived = measurePerformance('sim.field.abstract-advance', () =>
      advanceAbstractFieldOrder({
        ship,
        target,
        seconds: dt,
        cruiseSpeed: speed,
        obstacles,
        clearance,
        goal,
        ...(performance ? { performance } : {}),
        ...(bounds ? { bounds } : {}),
      })
    );
    noteTrafficProgress(ship, dt, distance(before, ship.position) < 0.01);
    return arrived ? finishFieldOrder(ship) : false;
  }
  return undefined;
}

function invalidFieldOrder(
  target: WorldPoint,
  goal: RouteGoalOptions,
  bounds?: ShipFlightBounds
): boolean {
  if (goal.radius) return false;
  return Boolean(
    bounds &&
    (target.x < bounds.left ||
      target.x > bounds.right ||
      target.y < bounds.top ||
      target.y > bounds.bottom)
  );
}

function stationaryTrafficWait(
  ship: FieldRouteShip,
  target: WorldPoint,
  dt: number,
  speed: number,
  obstacles: readonly FieldRouteObstacle[],
  clearance: number,
  performance?: ShipFlightPerformance,
  bounds?: ShipFlightBounds
): boolean {
  if (dt <= 0 || Math.hypot(ship.velocity.x, ship.velocity.y) > 0.1) return false;
  const gap = distance(ship.position, target);
  if (gap <= 0.5) return false;
  const travel = Math.min(gap, Math.max(0, speed) * dt);
  const next = {
    x: ship.position.x + ((target.x - ship.position.x) / gap) * travel,
    y: ship.position.y + ((target.y - ship.position.y) / gap) * travel,
  };
  const moving = obstacles.filter(
    (obstacle) =>
      Math.hypot(obstacle.velocity?.x ?? 0, obstacle.velocity?.y ?? 0) > 1 &&
      (obstacle.intent || distance(ship.position, obstacle.position) >= obstacle.radius + clearance)
  );
  if (trafficStepClear(ship.position, next, dt, moving, clearance, ship)) return false;
  brakeShip(ship, dt, performance, bounds);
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
  if (invalidFieldOrder(target, goal, bounds)) {
    finishFieldOrder(ship);
    brakeShip(ship, dt, performance, bounds);
    ship.angularThrust = 0;
    ship.turnRateRadiansPerSecond = 0;
    return false;
  }
  beginTrafficLeg(ship, target);
  const abstract = tryAbstractFieldOrder(
    ship,
    target,
    speed,
    dt,
    obstacles,
    clearance,
    goal,
    performance,
    bounds
  );
  if (abstract !== undefined) return abstract;
  return advancePhysicalFieldOrder(
    ship,
    target,
    speed,
    dt,
    obstacles,
    clearance,
    goal,
    performance,
    bounds
  );
}

function advancePhysicalFieldOrder(
  ship: FieldRouteShip,
  target: WorldPoint,
  speed: number,
  dt: number,
  obstacles: readonly FieldRouteObstacle[],
  clearance: number,
  goal: RouteGoalOptions,
  performance?: ShipFlightPerformance,
  bounds?: ShipFlightBounds
): boolean {
  const escape = trafficEscapeWaypoint(ship, obstacles, clearance, bounds);
  const runtime = fieldCommandClock(ship);
  const old = ship.routeState?.target;
  if (!old || routeGoalMoved(old, target)) runtime.reset();
  if (escape === null) {
    brakeShip(ship, dt, performance, bounds);
    runtime.reset();
    noteTrafficProgress(ship, dt, true);
    return false;
  }
  const destination = escape ?? target;
  const before = { ...ship.position };
  if (
    !escape &&
    stationaryTrafficWait(ship, destination, dt, speed, obstacles, clearance, performance, bounds)
  ) {
    ship.routeState ??= { target: { ...target }, points: [before, target], index: 1 };
    runtime.reset();
    noteTrafficProgress(ship, dt, true);
    return false;
  }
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
        // Prefer bow-first cruising, not precision work approaches or traffic escapes.
        preferForwardTravel: !escape && distance(ship.position, target) > 500,
        ...(bounds ? { bounds } : {}),
      },
      dt
    )
  );
  // Keep the existing saved target contract; forecast samples are presentation only.
  if (ship.routeState && !routeGoalMoved(ship.routeState.target, target)) {
    Object.assign(ship.routeState, { points, index: 1 });
  } else {
    ship.routeState = { target: { ...target }, points, index: 1 };
  }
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
