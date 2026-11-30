import type { WorldPoint } from '../../core/world-types';
import type { PhysicalShipState } from '../../core/physical-ship-state';
import { ensurePhysicalShipVelocity } from '../../core/physical-ship-state';
import type { ShipFlightBounds, ShipFlightPerformance } from '../../core/ship-flight-physics';
import { measurePerformance } from '../../core/performance-diagnostics';
import {
  circleRouteLegClear,
  routeGoalMoved,
  routeWaypointCaptureRadius,
  routeWaypointPassed,
} from '../../core/field-geometry';
import { advanceAutopilotRoute } from '../local-space/local-space-autopilot';
import { planPointRoute } from '../local-space/local-space-navigation';
import { trafficDestinationOccupied, trafficPlanningObstacles } from './field-traffic-obstacles';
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

interface RoutePose {
  readonly position: WorldPoint;
  readonly speed: number;
  routeState?: FieldRouteState;
}

interface RouteGoalOptions {
  readonly radius?: number;
  readonly predictionSeconds?: number;
  readonly minimumClearance?: number;
}

function blocked(
  start: WorldPoint,
  target: WorldPoint,
  obstacle: FieldRouteObstacle,
  clearance: number,
  predictionSeconds = 0
): boolean {
  const position = {
    x: obstacle.position.x + (obstacle.velocity?.x ?? 0) * predictionSeconds,
    y: obstacle.position.y + (obstacle.velocity?.y ?? 0) * predictionSeconds,
  };
  return !circleRouteLegClear(start, target, position, obstacle.radius + clearance);
}

function routeCandidates(target: WorldPoint, radius: number): WorldPoint[] {
  return [
    target,
    ...Array.from({ length: radius > 0 ? 8 : 0 }, (_, index) => {
      const angle = (index * Math.PI) / 4;
      return {
        x: target.x + Math.cos(angle) * radius * 0.85,
        y: target.y + Math.sin(angle) * radius * 0.85,
      };
    }),
  ];
}

/** One planner entry for fixed, moving and region goals, including exits. */
function makeRoute(
  start: WorldPoint,
  target: WorldPoint,
  obstacles: readonly FieldRouteObstacle[],
  clearance: number,
  bounds: ShipFlightBounds | undefined,
  goal: RouteGoalOptions
): readonly WorldPoint[] {
  const left = bounds?.left ?? 0;
  const top = bounds?.top ?? 0;
  const width = (bounds?.right ?? Math.max(4400, start.x + 250, target.x + 250)) - left;
  const height = (bounds?.bottom ?? Math.max(2700, start.y + 250, target.y + 250)) - top;
  const local = (point: WorldPoint) => ({ x: point.x - left, y: point.y - top });
  const global = (point: WorldPoint) => ({ x: point.x + left, y: point.y + top });
  const rocks = obstacles.map((rock) => ({
    ...rock,
    position: local(rock.position),
    routeBlocking: true,
    collisionRadius: rock.radius,
  }));
  const radius = goal.radius ?? 0;
  for (const candidate of routeCandidates(target, radius)) {
    const destination = local(candidate);
    if (destination.x < 0 || destination.y < 0 || destination.x > width || destination.y > height)
      continue;
    const planning = trafficPlanningObstacles(candidate, obstacles, clearance);
    if (trafficDestinationOccupied(candidate, planning, clearance)) continue;
    const planningIds = new Set(planning.map((body) => body.id));
    const predictionSeconds = goal.predictionSeconds ?? 0;
    if (
      planning.every(
        (rock) =>
          !blocked(start, candidate, rock, clearance) &&
          !blocked(start, candidate, rock, clearance, predictionSeconds)
      )
    )
      return [{ ...start }, candidate];
    const planned = planPointRoute({
      start: local(start),
      target: destination,
      asteroids: rocks.filter((rock) => planningIds.has(rock.id)),
      clearance,
      predictionSeconds,
      width,
      height,
    });
    const points = planned.route.map(global);
    if (points.length < 2) continue;
    const minimumClearance = goal.minimumClearance ?? clearance;
    if (
      points.slice(1).every((point, index) =>
        planning.every(
          (rock) =>
            !blocked(points[index]!, point, rock, minimumClearance) &&
            !blocked(points[index]!, point, rock, minimumClearance, predictionSeconds)
        )
      )
    )
      return points;
  }
  return [];
}

/** One committed route lifecycle; callers only supply the goal and physical inputs. */
export function fieldRouteTarget(
  ship: RoutePose,
  target: WorldPoint,
  obstacles: readonly FieldRouteObstacle[],
  clearance: number,
  _mode: 'grid' | 'patrol' = 'grid',
  bounds?: ShipFlightBounds,
  goal: RouteGoalOptions = {}
): WorldPoint | null {
  const planning = trafficPlanningObstacles(target, obstacles, clearance);
  let saved = ship.routeState;
  const capture = routeWaypointCaptureRadius(ship.speed);
  // A moving target can update the final leg without discarding a valid detour.
  if (saved && routeGoalMoved(saved.target, target) && !goal.radius) {
    const last = saved.points.length - 1;
    const before = saved.index === last ? ship.position : saved.points[last - 1]!;
    if (
      last > 0 &&
      !trafficDestinationOccupied(target, planning, clearance) &&
      planning.every(
        (rock) =>
          !blocked(before, target, rock, clearance) &&
          !blocked(before, target, rock, clearance, goal.predictionSeconds)
      )
    ) {
      saved = {
        target: { ...target },
        points: [...saved.points.slice(0, last), { ...target }],
        index: saved.index,
      };
      ship.routeState = saved;
    }
  }
  if (saved) {
    while (
      saved.index < saved.points.length - 1 &&
      routeWaypointPassed(
        ship.position,
        saved.points[saved.index]!,
        saved.points[saved.index - 1],
        capture
      )
    )
      saved.index += 1;
    const waypoint = saved.points[saved.index];
    if (
      !waypoint ||
      routeGoalMoved(saved.target, target) ||
      planning.some(
        (rock) =>
          blocked(ship.position, waypoint, rock, goal.minimumClearance ?? clearance) ||
          blocked(
            ship.position,
            waypoint,
            rock,
            goal.minimumClearance ?? clearance,
            goal.predictionSeconds
          )
      )
    )
      delete ship.routeState;
  }
  if (!ship.routeState) {
    const points = measurePerformance('sim.field.route-search', () =>
      makeRoute(ship.position, target, obstacles, clearance, bounds, goal)
    );
    if (!points.length) return null;
    ship.routeState = { target: { ...target }, points, index: 1 };
  }
  return ship.routeState.points[ship.routeState.index] ?? null;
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
    if (result.completed) delete ship.routeState;
    return false;
  }
  route!.index = result.nextIndex;
  if (!result.completed) return false;
  delete ship.routeState;
  endTrafficLeg(ship);
  return !routeGoalMoved(ship.position, target) && Math.hypot(ship.velocity.x, ship.velocity.y) <= 2;
}
