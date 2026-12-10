import type { LocalAsteroid } from '../../core/local-space-types';
import type { WorldPoint } from '../../core/world-types';
import {
  circleRouteLegClear,
  clampedSegmentProjection,
  distance,
  routeManeuverSeconds,
  routeCornerAngle,
  ROUTE_ACCELERATION_MARGIN,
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
    for (const prefix of prefixes) {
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
      if (seconds > bestTime) continue;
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

/** A tangent circular fillet, sampled for the actual shared route follower. */
function cornerArc(
  previous: WorldPoint,
  corner: WorldPoint,
  next: WorldPoint,
  radius: number,
  angle: number
): readonly WorldPoint[] {
  const inHeading = Math.atan2(corner.y - previous.y, corner.x - previous.x);
  const outHeading = Math.atan2(next.y - corner.y, next.x - corner.x);
  const sign = Math.sign(Math.sin(outHeading - inHeading));
  const trim = radius * Math.tan(angle / 2);
  const entry = {
    x: corner.x - Math.cos(inHeading) * trim,
    y: corner.y - Math.sin(inHeading) * trim,
  };
  const center = {
    x: entry.x - sign * Math.sin(inHeading) * radius,
    y: entry.y + sign * Math.cos(inHeading) * radius,
  };
  const startAngle = Math.atan2(entry.y - center.y, entry.x - center.x);
  const count = Math.max(3, Math.min(24, Math.ceil(Math.max(angle / 0.18, (radius * angle) / 18))));
  return Array.from({ length: count + 1 }, (_, index) => {
    const theta = startAngle + (sign * angle * index) / count;
    return { x: center.x + radius * Math.cos(theta), y: center.y + radius * Math.sin(theta) };
  });
}

function clearArc(
  route: readonly WorldPoint[],
  index: number,
  motion: RouteEntryMotion,
  obstacles: readonly RouteObstacle[],
  clearance: number,
  bounds: { width: number; height: number }
): readonly WorldPoint[] | undefined {
  const previous = route[index - 1]!;
  const corner = route[index]!;
  const next = route[index + 1]!;
  const angle = routeCornerAngle(route, index);
  if (angle < 0.28 || angle > Math.PI - 0.2) return undefined;
  const cruise = motion.cruiseSpeed ?? 80;
  const radius = Math.max(
    cruise ** 2 / Math.max(1, motion.acceleration * ROUTE_ACCELERATION_MARGIN),
    cruise / Math.max(0.1, motion.turnRate)
  );
  const available = Math.min(distance(previous, corner), distance(corner, next)) * 0.44;
  const maximum = Math.min(radius, available / Math.tan(angle / 2));
  for (const fraction of [1, 0.65, 0.4]) {
    const candidateRadius = maximum * fraction;
    if (candidateRadius < 15) break;
    const arc = cornerArc(previous, corner, next, candidateRadius, angle);
    if (!arc.every((point) => pointInside(point, bounds))) continue;
    const corridor = [previous, ...arc, next];
    if (segmentsClear(corridor, obstacles, clearance)) return arc;
  }
  return undefined;
}

function pointInside(point: WorldPoint, bounds: { width: number; height: number }): boolean {
  return point.x >= 0 && point.x <= bounds.width && point.y >= 0 && point.y <= bounds.height;
}

function segmentsClear(
  points: readonly WorldPoint[],
  obstacles: readonly RouteObstacle[],
  clearance: number
): boolean {
  return points
    .slice(1)
    .every((point, index) => routeSegmentClear(points[index]!, point, obstacles, clearance));
}

/** Round all eligible ordinary detour corners, not explicit RCS offsets or reversal stops. */
export function inertialRoundedRoute(
  route: readonly WorldPoint[],
  motion: RouteEntryMotion,
  obstacles: readonly RouteObstacle[],
  clearance: number,
  width: number,
  height: number,
  preserveFirstStop = false
): readonly WorldPoint[] {
  if (!motion.cruiseSpeed || route.length < 3) return route;
  const result: WorldPoint[] = [route[0]!];
  for (let index = 1; index < route.length - 1; index += 1) {
    const arc =
      preserveFirstStop && index === 1
        ? undefined
        : clearArc(route, index, motion, obstacles, clearance, { width, height });
    result.push(...(arc ?? [route[index]!]));
  }
  result.push(route[route.length - 1]!);
  // Adjacent fillets share a leg. Validate the entire assembled geometry as well.
  return segmentsClear(result, obstacles, clearance) ? result : route;
}

/** A live-drift tangent lead for a moderate retarget, rather than a full braking stop. */
export function routeEntryTurnLead(
  start: WorldPoint,
  waypoint: WorldPoint,
  motion: RouteEntryMotion
): WorldPoint | undefined {
  const speed = Math.hypot(motion.velocity.x, motion.velocity.y);
  const range = distance(start, waypoint);
  if (!motion.cruiseSpeed || speed < 20 || range < 80) return undefined;
  const drift = Math.atan2(motion.velocity.y, motion.velocity.x);
  const heading = Math.atan2(waypoint.y - start.y, waypoint.x - start.x);
  const angle = Math.acos(Math.max(-1, Math.min(1, Math.cos(drift - heading))));
  if (angle < 0.55 || angle >= 1.65) return undefined;
  const radius = Math.max(
    speed ** 2 / Math.max(1, motion.acceleration * ROUTE_ACCELERATION_MARGIN),
    speed / Math.max(0.1, motion.turnRate)
  );
  const lead = Math.min(range * 0.38, radius * Math.tan(angle / 2), 180);
  return { x: start.x + Math.cos(drift) * lead, y: start.y + Math.sin(drift) * lead };
}

export function roundedEntryRoute(
  route: readonly WorldPoint[],
  motion: RouteEntryMotion,
  obstacles: readonly RouteObstacle[],
  clearance: number,
  width: number,
  height: number,
  preserveFirstStop = false,
  allowEntryLead = false
): readonly WorldPoint[] {
  const ordinary = inertialRoundedRoute(
    route,
    motion,
    obstacles,
    clearance,
    width,
    height,
    preserveFirstStop
  );
  if (!allowEntryLead || preserveFirstStop || route.length < 2) return ordinary;
  const lead = routeEntryTurnLead(route[0]!, route[1]!, motion);
  if (!lead || !pointInside(lead, { width, height })) return ordinary;
  const candidate = [route[0]!, lead, ...route.slice(1)];
  if (!segmentsClear(candidate, obstacles, clearance)) return ordinary;
  const rounded = inertialRoundedRoute(candidate, motion, obstacles, clearance, width, height);
  if (distance(rounded[1]!, lead) < 0.01) return ordinary;
  return rounded;
}
