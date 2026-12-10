import type { LocalAsteroid } from '../../core/local-space-types';
import type { WorldPoint } from '../../core/world-types';
import {
  circleRouteLegClear,
  clampedSegmentProjection,
  distance,
  routeManeuverSeconds,
  routeShouldStrafe,
  squaredDistance,
  type RouteEntryMotion,
  type RouteSpeedProfile,
} from '../../core/field-geometry';
import { localAsteroidContactRadius } from './local-asteroid-footprint';

export type RouteObstacle = Pick<
  LocalAsteroid,
  'id' | 'position' | 'radius' | 'collisionRadius' | 'routeBlocking'
> & {
  readonly velocity?: WorldPoint;
  readonly physics?: Pick<LocalAsteroid['physics'], 'velocity'>;
};

export function routeObstacleVelocity(obstacle: RouteObstacle): WorldPoint | undefined {
  return obstacle.velocity ?? obstacle.physics?.velocity;
}

const MAX_FAST_ROUTE_HOPS = 10;
const FAST_ROUTE_EDGE_MARGIN = 55;

export function routeSegmentClear(
  start: WorldPoint,
  end: WorldPoint,
  obstacles: readonly RouteObstacle[],
  clearance: number
): boolean {
  return obstacles.every((obstacle) => {
    if (!obstacle.routeBlocking) return true;
    const radius = localAsteroidContactRadius(obstacle) + clearance;
    return circleRouteLegClear(start, end, obstacle.position, radius);
  });
}

/** One PvP two-flank waypoint, shared by committed combat routes and field routing. */
export function planFlankWaypoint(
  start: WorldPoint,
  target: WorldPoint,
  obstacles: readonly RouteObstacle[],
  clearance: number,
  width: number,
  height: number
): WorldPoint | null {
  const dx = target.x - start.x;
  const dy = target.y - start.y;
  const lengthSquared = Math.max(1, dx * dx + dy * dy);
  let nearest = Infinity;
  let blocker: RouteObstacle | undefined;
  for (const obstacle of obstacles) {
    const t = clampedSegmentProjection(obstacle.position, start, dx, dy, lengthSquared);
    const offsetX = start.x + dx * t - obstacle.position.x;
    const offsetY = start.y + dy * t - obstacle.position.y;
    const radius = localAsteroidContactRadius(obstacle) + clearance;
    if (
      !obstacle.routeBlocking ||
      offsetX * offsetX + offsetY * offsetY >= radius * radius ||
      t >= nearest
    )
      continue;
    nearest = t;
    blocker = obstacle;
  }
  if (!blocker) return null;

  const length = Math.max(1, Math.hypot(dx, dy));
  const flankRadius = (localAsteroidContactRadius(blocker) + clearance + 35) * 1.5;
  const candidates = [1, -1].map((sign) => ({
    x: Math.max(
      FAST_ROUTE_EDGE_MARGIN,
      Math.min(
        width - FAST_ROUTE_EDGE_MARGIN,
        blocker!.position.x - ((sign * dy) / length) * flankRadius
      )
    ),
    y: Math.max(
      FAST_ROUTE_EDGE_MARGIN,
      Math.min(
        height - FAST_ROUTE_EDGE_MARGIN,
        blocker!.position.y + ((sign * dx) / length) * flankRadius
      )
    ),
  }));
  return (
    candidates
      .map((point) => ({
        point,
        score:
          (routeSegmentClear(start, point, obstacles, clearance) ? 0 : 100000) +
          (routeSegmentClear(point, target, obstacles, clearance) ? 0 : 1000) +
          distance(start, point) +
          distance(point, target),
      }))
      .sort((left, right) => left.score - right.score)[0]?.point ?? null
  );
}

export function fastFlankRoute(
  start: WorldPoint,
  target: WorldPoint,
  obstacles: readonly RouteObstacle[],
  clearance: number,
  width: number,
  height: number
): readonly WorldPoint[] | null {
  const route: WorldPoint[] = [start];
  let current = start;
  for (let hop = 0; hop < MAX_FAST_ROUTE_HOPS; hop += 1) {
    const waypoint = planFlankWaypoint(current, target, obstacles, clearance, width, height);
    if (!waypoint) return [...route, target];
    if (distance(current, waypoint) < 15) return null;
    route.push(waypoint);
    current = waypoint;
  }
  return null;
}

const CORNER_RADIUS = 34;

function interpolate(a: WorldPoint, b: WorldPoint, ratio: number): WorldPoint {
  return {
    x: a.x + (b.x - a.x) * ratio,
    y: a.y + (b.y - a.y) * ratio,
  };
}

function quadratic(a: WorldPoint, b: WorldPoint, c: WorldPoint, t: number): WorldPoint {
  const oneMinus = 1 - t;
  return {
    x: oneMinus * oneMinus * a.x + 2 * oneMinus * t * b.x + t * t * c.x,
    y: oneMinus * oneMinus * a.y + 2 * oneMinus * t * b.y + t * t * c.y,
  };
}

export function roundRoute(route: readonly WorldPoint[]): readonly WorldPoint[] {
  if (route.length <= 2) return route;

  const result: WorldPoint[] = [route[0]!];

  for (let index = 1; index < route.length - 1; index += 1) {
    const previous = route[index - 1]!;
    const corner = route[index]!;
    const next = route[index + 1]!;
    const incomingRatio = Math.min(0.42, CORNER_RADIUS / Math.max(1, distance(previous, corner)));
    const outgoingRatio = Math.min(0.42, CORNER_RADIUS / Math.max(1, distance(corner, next)));
    const entry = interpolate(corner, previous, incomingRatio);
    const exit = interpolate(corner, next, outgoingRatio);
    result.push(entry);

    for (let sample = 1; sample <= 5; sample += 1) {
      result.push(quadratic(entry, corner, exit, sample / 6));
    }
    result.push(exit);
  }

  result.push(route[route.length - 1]!);
  return result;
}

/** Only change a local prefix; a distant final destination need not align with the bow. */
function offsetAnchors(route: readonly WorldPoint[]): number[] {
  const anchors = new Set([route.length - 1]);
  for (let index = 2; index < Math.min(route.length - 1, 5); index += 1) {
    anchors.add(index);
  }
  return [...anchors];
}

function offsetCandidates(
  start: WorldPoint,
  target: WorldPoint,
  heading: number
): readonly (readonly WorldPoint[])[] {
  const forward = { x: Math.cos(heading), y: Math.sin(heading) };
  const dx = target.x - start.x;
  const dy = target.y - start.y;
  const along = dx * forward.x + dy * forward.y;
  const offset = dy * forward.x - dx * forward.y;
  if (along < 120 || Math.abs(offset) < 12 || Math.abs(offset) > 180) return [];
  const candidates: WorldPoint[][] = [];
  for (const fraction of [0, 0.2, 0.4, 0.6]) {
    const entry = {
      x: start.x + forward.x * along * fraction,
      y: start.y + forward.y * along * fraction,
    };
    for (const advance of [0, Math.abs(offset) * 0.35]) {
      const exit = {
        x: entry.x - forward.y * offset + forward.x * advance,
        y: entry.y + forward.x * offset + forward.y * advance,
      };
      if (distance(exit, target) < 40) continue;
      candidates.push(fraction === 0 ? [start, exit, target] : [start, entry, exit, target]);
    }
  }
  return candidates;
}

/** Bounded local lane-change search; preserve the remaining committed geometry. */
export function preferredOffsetRoute(
  ordinary: readonly WorldPoint[],
  motion: RouteEntryMotion,
  obstacles: readonly RouteObstacle[],
  clearance: number,
  width: number,
  height: number
): readonly WorldPoint[] {
  const cruiseSpeed = motion.cruiseSpeed;
  if (!cruiseSpeed || ordinary.length < 3) return ordinary;
  const profile: RouteSpeedProfile = {
    cruiseSpeed,
    acceleration: motion.acceleration,
    turnRate: motion.turnRate,
    brakeAtEnd: true,
  };
  let best = ordinary;
  let bestTime = routeManeuverSeconds(ordinary, motion, profile);
  for (const anchor of offsetAnchors(ordinary)) {
    const prefixes = offsetCandidates(ordinary[0]!, ordinary[anchor]!, motion.headingRadians);
    const originalPrefix = ordinary.slice(0, anchor + 1);
    const localBudget = routeManeuverSeconds(originalPrefix, motion, profile) * 0.85;
    for (const prefix of prefixes) {
      if (routeManeuverSeconds(prefix, motion, profile) >= localBudget) continue;
      const candidate = [...prefix, ...ordinary.slice(anchor + 1)];
      const valid = validOffsetCandidate(
        candidate,
        prefix.length - 2,
        motion,
        profile,
        obstacles,
        clearance,
        width,
        height
      );
      if (!valid) continue;
      const seconds = routeManeuverSeconds(candidate, motion, profile);
      if (seconds >= bestTime) continue;
      bestTime = seconds;
      best = candidate;
    }
  }
  return best;
}

function validOffsetCandidate(
  route: readonly WorldPoint[],
  index: number,
  motion: RouteEntryMotion,
  profile: RouteSpeedProfile,
  obstacles: readonly RouteObstacle[],
  clearance: number,
  width: number,
  height: number
): boolean {
  const velocity = index === 1 ? motion.velocity : { x: 0, y: 0 };
  const pose = { headingRadians: motion.headingRadians, velocity };
  if (!routeShouldStrafe(pose, route, index, profile)) return false;
  return route
    .slice(1)
    .every(
      (point, i) =>
        point.x >= 0 &&
        point.x <= width &&
        point.y >= 0 &&
        point.y <= height &&
        routeSegmentClear(route[i]!, point, obstacles, clearance)
    );
}

export function pointClear(
  point: WorldPoint,
  obstacles: readonly RouteObstacle[],
  clearance: number
): boolean {
  return obstacles.every((asteroid) => {
    const radius = localAsteroidContactRadius(asteroid) + clearance;
    return squaredDistance(point, asteroid.position) >= radius * radius;
  });
}

export function predictedObstacles(
  obstacles: readonly RouteObstacle[],
  seconds: number
): readonly RouteObstacle[] {
  if (!(seconds > 0)) return obstacles;
  return obstacles.flatMap((obstacle) => {
    const velocity = routeObstacleVelocity(obstacle);
    if (!velocity || (velocity.x === 0 && velocity.y === 0)) return [obstacle];
    return [
      obstacle,
      {
        ...obstacle,
        position: {
          x: obstacle.position.x + velocity.x * seconds,
          y: obstacle.position.y + velocity.y * seconds,
        },
      },
    ];
  });
}
