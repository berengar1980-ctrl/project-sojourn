import type { WorldPoint } from '../../core/world-types';
import type { PhysicalShipState } from '../../core/physical-ship-state';
import { ensurePhysicalShipVelocity } from '../../core/physical-ship-state';
import type { ShipFlightBounds, ShipFlightPerformance } from '../../core/ship-flight-physics';
import { measurePerformance } from '../../core/performance-diagnostics';
import { distance, routeWaypointCaptureRadius } from '../../core/field-geometry';
import { advanceAutopilotRoute } from '../local-space/local-space-autopilot';
import { planPointRoute, routeSegmentClear } from '../local-space/local-space-navigation';
import {
  trafficDestinationOccupied,
  trafficPlanningObstacles,
} from './field-traffic-obstacles';
import {
  beginTrafficLeg,
  endTrafficLeg,
  noteTrafficProgress,
  trafficEscapeWaypoint,
} from './field-traffic-priority';

import type { FieldRouteObstacle } from '../../core/field-traffic-types';
export type { FieldRouteObstacle } from '../../core/field-traffic-types';

/** The active route is part of the ship's checkpoint, not hidden in a WeakMap. */
export interface FieldRouteState {
  readonly target: WorldPoint;
  readonly points: readonly WorldPoint[];
  index: number;
}

export interface FieldRouteShip extends PhysicalShipState {
  readonly speed: number;
  routeState?: FieldRouteState;
}

function blocked(
  start: WorldPoint,
  target: WorldPoint,
  obstacle: FieldRouteObstacle,
  clearance: number
): boolean {
  return !routeSegmentClear(
    start,
    target,
    [
      {
        id: obstacle.id,
        position: obstacle.position,
        radius: obstacle.radius,
        collisionRadius: obstacle.radius,
        routeBlocking: true,
      },
    ],
    clearance
  );
}

function makeRoute(
  start: WorldPoint,
  target: WorldPoint,
  obstacles: readonly FieldRouteObstacle[],
  clearance: number,
  mode: 'grid' | 'patrol',
  bounds?: ShipFlightBounds
): readonly WorldPoint[] {
  if (!obstacles.some((rock) => blocked(start, target, rock, clearance))) return [target];

  // Use the native campaign/PvP field planner rather than ad-hoc flank picking.
  // RouteBlocking and contact radius are the only obstacle fields used by it.
  let maxX = Math.max(start.x, target.x);
  let maxY = Math.max(start.y, target.y);
  const rocks = obstacles.map((rock) => {
    maxX = Math.max(maxX, rock.position.x);
    maxY = Math.max(maxY, rock.position.y);
    return {
      ...rock,
      routeBlocking: true,
      collisionRadius: rock.radius,
    };
  });
  const planned = planPointRoute({
    start,
    target,
    asteroids: rocks,
    clearance,
    searchOrder: mode === 'patrol' ? 'bounded' : 'flank-first',
    width: bounds ? bounds.right : Math.max(4400, maxX + 250),
    height: bounds ? bounds.bottom : Math.max(2700, maxY + 250),
  });
  // A compromised route may reduce desired clearance, but must still clear
  // every physical body. An unreachable route is represented by no points.
  if (planned.compromised) {
    if (planned.route.length === 0) return [];
    const safe = planned.route.every((point, index) => {
      if (index === 0) return true;
      const before = planned.route[index - 1]!;
      return obstacles.every((rock) => !blocked(before, point, rock, 0));
    });
    if (!safe) return [];
  }
  return planned.route.slice(1);
}

/** Returns a checkpointed waypoint on a safe route to the work target. */
export function fieldRouteTarget(
  ship: FieldRouteShip,
  target: WorldPoint,
  obstacles: readonly FieldRouteObstacle[],
  clearance: number,
  mode: 'grid' | 'patrol' = 'grid',
  bounds?: ShipFlightBounds
): WorldPoint | null {
  const planning = trafficPlanningObstacles(target, obstacles, clearance);
  const saved = ship.routeState;
  // A ship or drifting obstacle may have entered an already planned route.
  // Invalidate the checkpointed path before attempting to move through it.
  if (saved) {
    const nextWaypoint = saved.points[saved.index] ?? target;
    // A close route corner must be completed before recomputing it. Otherwise
    // drifting asteroid clearance halos force a new 5-10 m detour each tick
    // and a miner can circle forever without reaching its work target.
    const establishedCorner =
      distance(ship.position, nextWaypoint) <= routeWaypointCaptureRadius(ship.speed);
    if (
      !establishedCorner &&
      planning.some((obstacle) => blocked(ship.position, nextWaypoint, obstacle, clearance))
    )
      delete ship.routeState;
  }
  const current = ship.routeState;
  if (!current || distance(current.target, target) > 1 || current.index >= current.points.length) {
    // An occupied destination cannot be solved by repeated full-field searches.
    if (trafficDestinationOccupied(target, planning, clearance)) return null;
    const points = measurePerformance('sim.field.route-search', () =>
      makeRoute(ship.position, target, planning, clearance, mode, bounds)
    );
    if (points.length === 0) {
      delete ship.routeState;
      return null;
    }
    ship.routeState = {
      target: { ...target },
      points: [{ ...ship.position }, ...points],
      index: 1,
    };
  }
  const route = ship.routeState;
  return route?.points[route.index] ?? null;
}

export function moveFieldShip(
  ship: FieldRouteShip,
  target: WorldPoint,
  speed: number,
  dt: number,
  obstacles: readonly FieldRouteObstacle[],
  clearance: number,
  mode: 'grid' | 'patrol' = 'grid',
  performance?: ShipFlightPerformance,
  bounds?: ShipFlightBounds
): boolean {
  ensurePhysicalShipVelocity(ship);
  beginTrafficLeg(ship, target);
  const escape = trafficEscapeWaypoint(ship, obstacles, clearance);
  const waypoint =
    escape === undefined
      ? fieldRouteTarget(ship, target, obstacles, clearance, mode, bounds)
      : escape;
  if (!waypoint) {
    ship.velocity = { x: 0, y: 0 };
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
    if (result.completed) delete ship.routeState;
    return false;
  }
  route!.index = result.nextIndex;
  if (!result.completed) return false;
  delete ship.routeState;
  endTrafficLeg(ship);
  return distance(ship.position, target) < 2 && Math.hypot(ship.velocity.x, ship.velocity.y) <= 2;
}
