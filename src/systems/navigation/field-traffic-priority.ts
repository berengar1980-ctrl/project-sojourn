import type {
  FieldTrafficIntent,
  FieldRouteObstacle,
  FieldTrafficProgress,
} from '../../core/field-traffic-types';
import type { WorldPoint } from '../../core/world-types';
import { shipFlightBounds, type ShipFlightBounds } from '../../core/ship-flight-physics';
import { circleRouteLegClear, squaredDistance } from '../../core/field-geometry';

interface TrafficPose {
  readonly npcId?: string;
  readonly phase?: string;
  readonly position: WorldPoint;
  readonly headingRadians: number;
  readonly speed?: number;
  readonly routeState?: { readonly target: WorldPoint };
  trafficProgress?: FieldTrafficProgress;
}

type TrafficProgress = FieldTrafficProgress;

// Pairwise encounter identities are transient; recovery timers and departure
// belong to the owning physical actor and survive a checkpoint.
const encounterMaps = new WeakMap<TrafficProgress, WeakMap<TrafficProgress, string>>();
const intentOwners = new WeakMap<FieldTrafficIntent, TrafficProgress>();
const ESCAPE_BLOCK_TIMEOUT = 2;

function encounters(entry: TrafficProgress): WeakMap<TrafficProgress, string> {
  const existing = encounterMaps.get(entry);
  if (existing) return existing;
  const created = new WeakMap<TrafficProgress, string>();
  encounterMaps.set(entry, created);
  return created;
}

function state(pose: TrafficPose, id = pose.npcId ?? ''): TrafficProgress {
  const existing = pose.trafficProgress;
  if (existing) {
    if (id) existing.id = id;
    return existing;
  }
  const entry: TrafficProgress = {
    id,
    priority: 1,
    fixed: false,
    waiting: 0,
    sampleSeconds: 0,
    sampleDistance: 0,
    escapeBlockedSeconds: 0,
  };
  pose.trafficProgress = entry;
  return entry;
}

export function registerTrafficPose(
  pose: TrafficPose,
  id: string,
  fixed = false,
  bounds?: { readonly width: number; readonly height: number },
  departing = false
): void {
  const entry = state(pose, id);
  entry.fixed = fixed;
  if (bounds) entry.bounds = bounds;
  entry.priority = departing || pose.phase === 'exiting' ? 2 : 1;
  if (fixed || pose.phase === 'mining' || pose.phase === 'salvaging' || pose.phase === 'scanning') {
    delete entry.direction;
    delete entry.escape;
    entry.escapeBlockedSeconds = 0;
    encounterMaps.delete(entry);
    entry.waiting = 0;
  }
}

export function registeredTrafficFlightBounds(pose: TrafficPose): ShipFlightBounds | undefined {
  const bounds = pose.trafficProgress?.bounds;
  return bounds ? shipFlightBounds(bounds.width, bounds.height) : undefined;
}

export function trafficIntent(pose: TrafficPose, id: string): FieldTrafficIntent {
  const entry = state(pose, id);
  const intent: FieldTrafficIntent = {
    priority: entry.priority,
    movable: !entry.fixed && Boolean(entry.direction),
    waitingSeconds: entry.waiting,
    ...(entry.direction ? { direction: entry.direction } : {}),
  };
  intentOwners.set(intent, entry);
  return intent;
}

export function beginTrafficLeg(pose: TrafficPose, target: WorldPoint, id?: string): void {
  const entry = state(pose, id);
  if (entry.target && squaredDistance(entry.target, target) > 80 ** 2 && !entry.escape) {
    entry.waiting = 0;
    entry.sampleSeconds = 0;
    delete entry.escape;
    encounterMaps.delete(entry);
  }
  entry.target = target;
  const dx = target.x - pose.position.x;
  const dy = target.y - pose.position.y;
  const length = Math.hypot(dx, dy);
  if (length > 0.001) entry.direction = { x: dx / length, y: dy / length };
  else delete entry.direction;
  if (entry.sampleSeconds === 0)
    entry.sampleDistance = entry.escape
      ? Math.sqrt(squaredDistance(pose.position, entry.escape))
      : length;
}

export function endTrafficLeg(pose: TrafficPose): void {
  const entry = pose.trafficProgress;
  if (!entry) return;
  delete entry.direction;
  delete entry.target;
  encounterMaps.delete(entry);
  delete entry.escape;
  entry.escapeBlockedSeconds = 0;
  entry.waiting = 0;
  entry.sampleSeconds = 0;
}

/** A stable tie-breaker for equally ranked ships at the start of an encounter. */
export function hasTrafficPriority(
  selfId: string,
  self: FieldTrafficIntent,
  otherId: string,
  other: FieldTrafficIntent
): boolean {
  if (self.priority !== other.priority) return self.priority > other.priority;
  const selfWait = Math.floor(self.waitingSeconds * 4);
  const otherWait = Math.floor(other.waitingSeconds * 4);
  if (selfWait !== otherWait) return selfWait > otherWait;
  return selfId < otherId;
}

export function yieldsToTraffic(
  pose: TrafficPose,
  obstacle: FieldRouteObstacle,
  clearance = 65
): boolean {
  const entry = state(pose);
  const other = obstacle.intent;
  if (!entry.id || !other) return true;
  const owner = intentOwners.get(other);
  const nearby =
    squaredDistance(pose.position, obstacle.position) < (clearance + obstacle.radius + 180) ** 2;
  if (!nearby || !other.movable) {
    if (owner) {
      encounters(entry).delete(owner);
      encounters(owner).delete(entry);
    }
    return true;
  }
  if (!owner)
    return !hasTrafficPriority(entry.id, trafficIntent(pose, entry.id), obstacle.id, other);
  const winner = encounters(entry).get(owner) ?? encounters(owner).get(entry);
  if (winner) return winner !== entry.id;
  const selected = hasTrafficPriority(entry.id, trafficIntent(pose, entry.id), obstacle.id, other)
    ? entry.id
    : obstacle.id;
  encounters(entry).set(owner, selected);
  encounters(owner).set(entry, selected);
  return selected !== entry.id;
}

export function noteTrafficProgress(pose: TrafficPose, dt: number, blocked: boolean): void {
  const entry = state(pose);
  if (blocked) {
    entry.waiting += dt;
    if (entry.escape) entry.escapeBlockedSeconds += dt;
  } else if (!entry.escape) entry.escapeBlockedSeconds = 0;
  const target = entry.escape ?? entry.target;
  if (!target) return;
  entry.sampleSeconds += dt;
  if (entry.sampleSeconds < 2) return;
  const remaining = Math.sqrt(squaredDistance(pose.position, target));
  const progressed = entry.sampleDistance - remaining > (entry.escape ? 1 : 8);
  if (progressed && !blocked) {
    entry.waiting = 0;
    entry.escapeBlockedSeconds = 0;
  } else if (!blocked) {
    entry.waiting += entry.sampleSeconds;
    if (entry.escape) entry.escapeBlockedSeconds += entry.sampleSeconds;
  }
  entry.sampleSeconds = 0;
  entry.sampleDistance = remaining;
}

function escapePathClear(
  start: WorldPoint,
  end: WorldPoint,
  obstacles: readonly FieldRouteObstacle[],
  clearance: number
): boolean {
  return obstacles.every((obstacle) =>
    circleRouteLegClear(start, end, obstacle.position, obstacle.radius + clearance)
  );
}

function insideTrafficBounds(
  pose: TrafficPose,
  point: WorldPoint,
  limits?: ShipFlightBounds
): boolean {
  if (limits) {
    return (
      point.x >= limits.left &&
      point.x <= limits.right &&
      point.y >= limits.top &&
      point.y <= limits.bottom
    );
  }
  if (point.x < 0 || point.y < 0) return false;
  const bounds = state(pose).bounds;
  return !bounds || (point.x <= bounds.width && point.y <= bounds.height);
}

function escapePoint(
  pose: TrafficPose,
  blocker: FieldRouteObstacle,
  obstacles: readonly FieldRouteObstacle[],
  clearance: number,
  direction: WorldPoint,
  limits?: ShipFlightBounds,
  rejected?: WorldPoint
): WorldPoint | undefined {
  const length = Math.max(80, blocker.radius + clearance + 24);
  // Screen coordinates: right of a forward vector is (-y, x).
  const angles = blocker.intent
    ? [Math.PI / 2, -Math.PI / 2, Math.PI]
    : [
        0,
        Math.PI / 4,
        -Math.PI / 4,
        Math.PI / 2,
        -Math.PI / 2,
        Math.PI,
        (3 * Math.PI) / 4,
        (-3 * Math.PI) / 4,
      ];
  for (const angle of angles) {
    const x = direction.x * Math.cos(angle) - direction.y * Math.sin(angle);
    const y = direction.x * Math.sin(angle) + direction.y * Math.cos(angle);
    const point = { x: pose.position.x + x * length, y: pose.position.y + y * length };
    if (rejected && squaredDistance(point, rejected) < 24 ** 2) continue;
    if (!insideTrafficBounds(pose, point, limits)) continue;
    if (
      obstacles.some(
        (other) => squaredDistance(point, other.position) < (other.radius + clearance) ** 2
      )
    )
      continue;
    if (escapePathClear(pose.position, point, obstacles, clearance)) return point;
  }
  return undefined;
}

/** Prefer actual separation from a solid that already overlaps the route margin. */
function escapeDirection(
  pose: TrafficPose,
  blocker: FieldRouteObstacle,
  clearance: number,
  direction: WorldPoint
): WorldPoint {
  const x = pose.position.x - blocker.position.x;
  const y = pose.position.y - blocker.position.y;
  const length = Math.hypot(x, y);
  if (!blocker.intent && length > 0 && length < blocker.radius + clearance) {
    return { x: x / length, y: y / length };
  }
  return direction;
}

/** One committed local escape, never a teleport or a second movement step. */
export function completeTrafficEscape(pose: TrafficPose): void {
  const entry = state(pose);
  delete entry.escape;
  entry.waiting = 0;
  entry.sampleSeconds = 0;
  entry.escapeBlockedSeconds = 0;
}

export function needsTrafficEscape(pose: TrafficPose): boolean {
  const entry = pose.trafficProgress;
  return Boolean(entry && !entry.fixed && (entry.escape || entry.waiting >= 1.5));
}

export function trafficEscapeWaypoint(
  pose: TrafficPose,
  obstacles: readonly FieldRouteObstacle[],
  clearance: number,
  limits?: ShipFlightBounds,
  arrivalRadius = 2
): WorldPoint | null | undefined {
  const entry = state(pose);
  let rejected: WorldPoint | undefined;
  if (entry.escape) {
    if (squaredDistance(pose.position, entry.escape) > arrivalRadius ** 2) {
      if (entry.escapeBlockedSeconds < ESCAPE_BLOCK_TIMEOUT) {
        return escapePathClear(pose.position, entry.escape, obstacles, clearance)
          ? entry.escape
          : null;
      }
      rejected = entry.escape;
    }
    const waiting = entry.waiting;
    completeTrafficEscape(pose);
    if (rejected) entry.waiting = waiting;
  }
  if (entry.fixed || entry.waiting < 1.5 || !entry.direction) return undefined;
  // Ships participate in right-of-way. After a longer stall, a solid rock
  // can also require the same committed, geometry-checked departure.
  const blocker = obstacles
    .filter(
      (other) =>
        (other.intent || (entry.waiting >= 3 && Math.abs(pose.speed ?? 0) < 5)) &&
        squaredDistance(pose.position, other.position) < (clearance + other.radius + 100) ** 2
    )
    .sort(
      (a, b) =>
        squaredDistance(pose.position, a.position) - squaredDistance(pose.position, b.position)
    )[0];
  if (!blocker) {
    encounterMaps.delete(entry);
    return undefined;
  }
  const yields = !blocker.intent || yieldsToTraffic(pose, blocker, clearance);
  if (!yields && entry.waiting < 5) return undefined;
  const escape = escapePoint(
    pose,
    blocker,
    obstacles,
    clearance,
    escapeDirection(pose, blocker, clearance, entry.direction),
    limits,
    rejected
  );
  if (escape) {
    entry.escape = escape;
    entry.escapeBlockedSeconds = 0;
    entry.sampleSeconds = 0;
    entry.sampleDistance = Math.sqrt(squaredDistance(pose.position, escape));
  } else if (rejected) completeTrafficEscape(pose);
  return escape;
}
