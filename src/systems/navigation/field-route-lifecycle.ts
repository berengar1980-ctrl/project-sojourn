import type { WorldPoint } from '../../core/world-types';
import type { ShipFlightBounds } from '../../core/ship-flight-physics';
import type { FieldRouteObstacle } from '../../core/field-traffic-types';
import { measurePerformance } from '../../core/performance-diagnostics';
import {
  fieldRouteLegClear,
  routePhysicalSpeed,
  routeEntryBrakingPoint,
  routeGoalMoved,
  routeWaypointCaptureRadius,
  routeWaypointPassed,
  squaredDistance,
  type RouteEntryMotion,
} from '../../core/field-geometry';
import { planPointRoute } from '../local-space/local-space-navigation';
import { routeEntryTurnLead } from '../local-space/local-space-route-flanks';

function occupiesTrafficDestination(
  target: WorldPoint,
  obstacle: FieldRouteObstacle,
  clearance: number
): boolean {
  return (
    Boolean(obstacle.velocity) &&
    squaredDistance(target, obstacle.position) < (obstacle.radius + clearance) ** 2
  );
}

export function trafficDestinationOccupied(
  target: WorldPoint,
  obstacles: readonly FieldRouteObstacle[],
  clearance: number
): boolean {
  return obstacles.some((obstacle) => occupiesTrafficDestination(target, obstacle, clearance));
}

/** A departing ship is not a permanent obstruction of another ship's goal.
 * Omit it only from geometric route planning, never from the swept step check.
 */
export function trafficPlanningObstacles(
  target: WorldPoint,
  obstacles: readonly FieldRouteObstacle[],
  clearance: number
): readonly FieldRouteObstacle[] {
  return obstacles.filter(
    (obstacle) =>
      !obstacle.intent?.movable || !occupiesTrafficDestination(target, obstacle, clearance)
  );
}

/** The active route is part of the ship's checkpoint, not hidden in a WeakMap. */
export interface FieldRouteState {
  readonly target: WorldPoint;
  readonly points: readonly WorldPoint[];
  index: number;
}

interface RoutePose {
  readonly position: WorldPoint;
  readonly speed: number;
  readonly velocity?: WorldPoint;
  routeState?: FieldRouteState;
}

export interface RouteGoalOptions {
  readonly radius?: number;
  /** Optional alternative destinations for a blocked tactical point, not an arrival region. */
  readonly fallbackRadius?: number;
  readonly predictionSeconds?: number;
  readonly entryMotion?: RouteEntryMotion;
  readonly minimumClearance?: number;
  readonly owner?: object;
  readonly deltaSeconds?: number;
  /** Player order execution already owns waypoint advancement. */
  readonly advanceWaypoints?: boolean;
  readonly waypointCaptureLimit?: number;
  /** Crew detection and crossing-traffic yielding decide when to replan moving bodies. */
  readonly retainMovingObstacles?: boolean;
}

const retryByOwner = new WeakMap<object, { target: WorldPoint; remaining: number }>();

function canRetryRoute(owner: object, target: WorldPoint, seconds: number): boolean {
  const retry = retryByOwner.get(owner);
  if (!retry || routeGoalMoved(retry.target, target)) return true;
  retry.remaining = Math.max(0, retry.remaining - seconds);
  return retry.remaining === 0;
}

function routeCandidates(target: WorldPoint, radius: number, start?: WorldPoint): WorldPoint[] {
  return [
    target,
    ...Array.from({ length: radius > 0 ? 8 : 0 }, (_, index) => {
      const angle = (index * Math.PI) / 4;
      return {
        x: target.x + Math.cos(angle) * radius * 0.85,
        y: target.y + Math.sin(angle) * radius * 0.85,
      };
    }).filter(
      (point) => !start || squaredDistance(start, point) > Math.min(100, radius * 0.5) ** 2
    ),
  ];
}

function outsideRouteBounds(point: WorldPoint, width: number, height: number): boolean {
  return point.x < 0 || point.y < 0 || point.x > width || point.y > height;
}

function directRouteClear(
  start: WorldPoint,
  target: WorldPoint,
  obstacles: readonly FieldRouteObstacle[],
  clearance: number,
  goal: RouteGoalOptions
): boolean {
  if (goal.entryMotion && routeEntryBrakingPoint(start, target, goal.entryMotion)) return false;
  if (goal.entryMotion && goal.minimumClearance !== undefined) {
    if (routeEntryTurnLead(start, target, goal.entryMotion)) return false;
  }
  return obstacles.every((rock) =>
    fieldRouteLegClear(start, target, rock, clearance, goal.predictionSeconds ?? 0)
  );
}

function routePlanningMotion(goal: RouteGoalOptions) {
  return {
    predictionSeconds: goal.predictionSeconds ?? 0,
    ...(goal.entryMotion ? { entryMotion: goal.entryMotion } : {}),
    ...(goal.minimumClearance === undefined ? {} : { minimumClearance: goal.minimumClearance }),
  };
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
  const radius = goal.radius || goal.fallbackRadius || 0;
  for (const candidate of routeCandidates(
    target,
    radius,
    goal.fallbackRadius ? start : undefined
  )) {
    const destination = local(candidate);
    if (outsideRouteBounds(destination, width, height)) continue;
    const planning = trafficPlanningObstacles(candidate, obstacles, clearance);
    if (trafficDestinationOccupied(candidate, planning, goal.minimumClearance ?? clearance))
      continue;
    const planningIds = new Set(planning.map((body) => body.id));
    if (directRouteClear(start, candidate, planning, clearance, goal))
      return [{ ...start }, candidate];
    const planned = planPointRoute({
      start: local(start),
      target: destination,
      asteroids: rocks.filter((rock) => planningIds.has(rock.id)),
      clearance,
      ...routePlanningMotion(goal),
      width,
      height,
    });
    const points = planned.route.map(global);
    if (points.length < 2) continue;
    if (plannedRouteClear(points, planning, clearance, goal, planned.compromised)) return points;
  }
  return [];
}

function plannedRouteClear(
  points: readonly WorldPoint[],
  obstacles: readonly FieldRouteObstacle[],
  clearance: number,
  goal: RouteGoalOptions,
  compromised: boolean
): boolean {
  const minimum = goal.minimumClearance ?? clearance;
  const currentOnly = compromised && goal.retainMovingObstacles && goal.entryMotion;
  const prediction = currentOnly ? 0 : (goal.predictionSeconds ?? 0);
  return points
    .slice(1)
    .every((point, index) =>
      obstacles.every((rock) =>
        fieldRouteLegClear(points[index]!, point, rock, minimum, prediction)
      )
    );
}

function insideRouteBounds(point: WorldPoint, bounds?: ShipFlightBounds): boolean {
  if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) return false;
  if (!bounds) return true;
  return (
    point.x >= bounds.left &&
    point.x <= bounds.right &&
    point.y >= bounds.top &&
    point.y <= bounds.bottom
  );
}

/** A reversed order is not target drift: don't keep steering toward an obsolete leg. */
function reversesRouteGoal(
  position: WorldPoint,
  previousGoal: WorldPoint,
  nextGoal: WorldPoint
): boolean {
  return (
    (previousGoal.x - position.x) * (nextGoal.x - position.x) +
      (previousGoal.y - position.y) * (nextGoal.y - position.y) <
    0
  );
}

function refreshMovingRouteGoal(
  ship: RoutePose,
  target: WorldPoint,
  planning: readonly FieldRouteObstacle[],
  clearance: number,
  goal: RouteGoalOptions,
  bounds?: ShipFlightBounds
): FieldRouteState | undefined {
  let saved = ship.routeState;
  if (saved && reversesRouteGoal(ship.position, saved.target, target)) {
    delete ship.routeState;
    return undefined;
  }
  // A moving target can update the final leg without discarding a valid detour.
  if (saved && routeGoalMoved(saved.target, target) && !goal.radius) {
    const last = saved.points.length - 1;
    const before = saved.index === last ? ship.position : saved.points[last - 1]!;
    if (
      last > 0 &&
      insideRouteBounds(target, bounds) &&
      !trafficDestinationOccupied(target, planning, clearance) &&
      planning.every((rock) =>
        fieldRouteLegClear(before, target, rock, clearance, goal.predictionSeconds)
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
  return saved;
}

/** Free traffic yields using the live swept-step check, not a second forecast detour. */
function routeForecastObstacles(
  obstacles: readonly FieldRouteObstacle[],
  seconds = 0
): readonly FieldRouteObstacle[] {
  if (seconds <= 0) return obstacles;
  return obstacles.map((rock) => (rock.intent ? { ...rock, velocity: { x: 0, y: 0 } } : rock));
}

function routeValidationObstacles(
  planning: readonly FieldRouteObstacle[],
  goal: RouteGoalOptions
): readonly FieldRouteObstacle[] {
  return goal.retainMovingObstacles
    ? planning.filter((rock) => !rock.velocity || Math.hypot(rock.velocity.x, rock.velocity.y) < 1)
    : planning;
}

function reachedFallback(
  ship: RoutePose,
  route: FieldRouteState,
  capture: number,
  goal: RouteGoalOptions
): boolean {
  const end = route.points[route.index];
  return (
    Boolean(goal.fallbackRadius) &&
    route.index === route.points.length - 1 &&
    end !== undefined &&
    squaredDistance(end, route.target) > 1 &&
    routeWaypointPassed(ship.position, end, route.points[route.index - 1], capture)
  );
}

/** One committed route lifecycle; callers only supply the goal and physical inputs. */
export function fieldRouteTarget(
  ship: RoutePose,
  target: WorldPoint,
  obstacles: readonly FieldRouteObstacle[],
  clearance: number,
  bounds?: ShipFlightBounds,
  goal: RouteGoalOptions = {}
): WorldPoint | null {
  const forecast = routeForecastObstacles(obstacles, goal.predictionSeconds);
  const planning = trafficPlanningObstacles(target, forecast, clearance);
  const validation = routeValidationObstacles(planning, goal);
  const saved = refreshMovingRouteGoal(ship, target, planning, clearance, goal, bounds);
  const capture = Math.min(
    routeWaypointCaptureRadius(routePhysicalSpeed(ship)),
    goal.waypointCaptureLimit ?? Infinity
  );
  if (saved) {
    while (
      goal.advanceWaypoints !== false &&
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
      reachedFallback(ship, saved, capture, goal) ||
      !insideRouteBounds(waypoint, bounds) ||
      !insideRouteBounds(saved.points[saved.points.length - 1]!, bounds) ||
      routeGoalMoved(saved.target, target) ||
      validation.some(
        (rock) =>
          !fieldRouteLegClear(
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
  const owner = goal.owner ?? ship;
  if (!ship.routeState) {
    if (!canRetryRoute(owner, target, goal.deltaSeconds ?? 0.65)) return null;
    const points = measurePerformance('sim.field.route-search', () =>
      makeRoute(ship.position, target, forecast, clearance, bounds, goal)
    );
    if (!points.length) {
      retryByOwner.set(owner, { target: { ...target }, remaining: 0.65 });
      return null;
    }
    ship.routeState = { target: { ...target }, points, index: 1 };
  }
  retryByOwner.delete(owner);
  return ship.routeState.points[ship.routeState.index] ?? null;
}
