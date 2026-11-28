import type { LocalAsteroid } from '../../core/local-space-types';
import type { WorldPoint } from '../../core/world-types';
import { distance, squaredDistance } from '../../core/field-geometry';
import { localAsteroidContactRadius } from './local-asteroid-footprint';
import { fastFlankRoute, routeSegmentClear, type RouteObstacle } from './local-space-route-flanks';
export { planFlankWaypoint, routeSegmentClear } from './local-space-route-flanks';
export { fastFlankRoute } from './local-space-route-flanks';
export type { RouteObstacle } from './local-space-route-flanks';

/** The point-route planner needs geometry, not a simulated asteroid body. */
interface GridNode extends WorldPoint {
  readonly column: number;
  readonly row: number;
}

interface RouteCandidate {
  readonly points: readonly WorldPoint[];
  readonly cost: number;
}

export interface RoutePlanningOptions {
  readonly surfaceDistance?: number;
  readonly start: WorldPoint;
  readonly target: LocalAsteroid;
  readonly asteroids: readonly RouteObstacle[];
  readonly clearance: number;
  readonly width: number;
  readonly height: number;
}

export interface PointRoutePlanningOptions {
  readonly start: WorldPoint;
  readonly target: WorldPoint;
  readonly asteroids: readonly RouteObstacle[];
  readonly clearance: number;
  readonly width: number;
  readonly height: number;
  /** Project moving field bodies by their real velocity before planning. */
  readonly predictionSeconds?: number;
  /** Work approaches prefer the precise legacy grid; combat uses PvP flank-first search. */
  readonly searchOrder?: 'flank-first' | 'grid-first';
  /** Permit one safe departure segment when the current position is inside the route margin. */
  readonly startRecoveryClearance?: number;
}

export interface PointRoutePlan {
  readonly route: readonly WorldPoint[];
  readonly compromised: boolean;
}

/** Shared work-site geometry for mining, salvage, and future field interactions. */
export function workSurfaceDistance(radius: number, standoff: number): number {
  return Math.max(0, radius) + Math.max(0, standoff);
}

export function workPointFromDirection(
  center: WorldPoint,
  radius: number,
  standoff: number,
  direction: WorldPoint
): WorldPoint {
  const length = Math.hypot(direction.x, direction.y) || 1;
  const range = workSurfaceDistance(radius, standoff);
  return {
    x: center.x + (direction.x / length) * range,
    y: center.y + (direction.y / length) * range,
  };
}

export function withinWorkRange(
  point: WorldPoint,
  center: WorldPoint,
  radius: number,
  standoff: number,
  tolerance = 0
): boolean {
  return distance(point, center) <= workSurfaceDistance(radius, standoff) + Math.max(0, tolerance);
}

interface QueueEntry {
  readonly key: string;
  readonly priority: number;
}

class MinPriorityQueue {
  private readonly entries: QueueEntry[] = [];

  get size(): number {
    return this.entries.length;
  }

  push(entry: QueueEntry): void {
    this.entries.push(entry);
    let index = this.entries.length - 1;
    while (index > 0) {
      const parent = Math.floor((index - 1) / 2);
      if (this.entries[parent]!.priority <= entry.priority) break;
      this.entries[index] = this.entries[parent]!;
      index = parent;
    }
    this.entries[index] = entry;
  }

  pop(): QueueEntry | null {
    const first = this.entries[0];
    const last = this.entries.pop();
    if (!first || !last) return first ?? null;
    if (this.entries.length === 0) return first;

    let index = 0;
    while (true) {
      const left = index * 2 + 1;
      const right = left + 1;
      if (left >= this.entries.length) break;
      const smaller =
        right < this.entries.length && this.entries[right]!.priority < this.entries[left]!.priority
          ? right
          : left;
      if (this.entries[smaller]!.priority >= last.priority) break;
      this.entries[index] = this.entries[smaller]!;
      index = smaller;
    }
    this.entries[index] = last;
    return first;
  }
}

const GRID_SIZE = 44;
const APPROACH_SAMPLES = 16;
const CORNER_RADIUS = 34;
const MAX_ROUTE_CANDIDATES = 4;

function key(column: number, row: number): string {
  return column + ':' + row;
}

function obstacleList(
  asteroids: readonly RouteObstacle[],
  targetId: string
): readonly RouteObstacle[] {
  return asteroids.filter((asteroid) => asteroid.id !== targetId && asteroid.routeBlocking);
}

function pointClear(
  point: WorldPoint,
  obstacles: readonly RouteObstacle[],
  clearance: number
): boolean {
  return obstacles.every((asteroid) => {
    const radius = localAsteroidContactRadius(asteroid) + clearance;
    return squaredDistance(point, asteroid.position) >= radius * radius;
  });
}

function predictedObstacles(
  obstacles: readonly RouteObstacle[],
  seconds: number
): readonly RouteObstacle[] {
  if (!(seconds > 0)) return obstacles;
  return obstacles.map((obstacle) =>
    obstacle.velocity
      ? {
          ...obstacle,
          position: {
            x: obs