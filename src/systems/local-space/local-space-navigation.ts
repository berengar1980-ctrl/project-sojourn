import type { LocalAsteroid } from '../../core/local-space-types';
import type { WorldPoint } from '../../core/world-types';
import {
  distance,
  routeCornerRequiresStop,
  routeEntryBrakingPoint,
  type RouteEntryMotion,
} from '../../core/field-geometry';
import { localAsteroidContactRadius } from './local-asteroid-footprint';
import { planFieldPatrolRoute } from '../navigation/field-patrol-route';
import { workPointFromDirection, workSurfaceDistance } from './local-space-work-geometry';
import {
  fastFlankRoute,
  roundedEntryRoute,
  roundRoute,
  preferredOffsetRoute,
  pointClear,
  predictedObstacles,
  routeSegmentClear,
  type RouteObstacle,
} from './local-space-route-flanks';
export { fastFlankRoute, planFlankWaypoint, routeSegmentClear } from './local-space-route-flanks';
export type { RouteObstacle } from './local-space-route-flanks';

interface GridNode extends WorldPoint {
  readonly column: number;
  readonly row: number;
}

interface RouteCandidate {
  readonly points: readonly WorldPoint[];
  readonly cost: number;
}

export interface RoutePlanningOptions {
  readonly entryMotion?: RouteEntryMotion;
  readonly predictionSeconds?: number;
  readonly minimumClearance?: number;
  readonly surfaceDistance?: number;
  readonly preferredApproach?: WorldPoint;
  readonly avoidApproach?: WorldPoint;
  readonly start: WorldPoint;
  readonly target: LocalAsteroid;
  readonly asteroids: readonly RouteObstacle[];
  readonly clearance: number;
  readonly width: number;
  readonly height: number;
}

export interface PointRoutePlanningOptions {
  readonly entryMotion?: RouteEntryMotion;
  readonly minimumClearance?: number;
  readonly start: WorldPoint;
  readonly target: WorldPoint;
  readonly asteroids: readonly RouteObstacle[];
  readonly clearance: number;
  readonly width: number;
  readonly height: number;
  /** Project moving field bodies by their real velocity before planning. */
  readonly predictionSeconds?: number;
  readonly startRecoveryClearance?: number;
  readonly previewEntryLead?: boolean;
  readonly previewDirectEntry?: boolean;
}

export interface PointRoutePlan {
  readonly route: readonly WorldPoint[];
  readonly compromised: boolean;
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
const MAX_ROUTE_CANDIDATES = 4;

function key(column: number, row: number): string {
  return column + ':' + row;
}

function gridNode(column: number, row: number): GridNode {
  return {
    column,
    row,
    x: column * GRID_SIZE + GRID_SIZE / 2,
    y: row * GRID_SIZE + GRID_SIZE / 2,
  };
}

function closestGridNode(point: WorldPoint, columns: number, rows: number): GridNode {
  const column = Math.max(0, Math.min(columns - 1, Math.floor(point.x / GRID_SIZE)));
  const row = Math.max(0, Math.min(rows - 1, Math.floor(point.y / GRID_SIZE)));
  return gridNode(column, row);
}

function neighbors(node: GridNode, columns: number, rows: number): readonly GridNode[] {
  const result: GridNode[] = [];

  for (let rowOffset = -1; rowOffset <= 1; rowOffset += 1) {
    for (let columnOffset = -1; columnOffset <= 1; columnOffset += 1) {
      if (columnOffset === 0 && rowOffset === 0) continue;
      const column = node.column + columnOffset;
      const row = node.row + rowOffset;
      if (column < 0 || row < 0 || column >= columns || row >= rows) continue;
      result.push(gridNode(column, row));
    }
  }

  return result;
}

function reconstructRoute(
  cameFrom: ReadonlyMap<string, string>,
  nodes: ReadonlyMap<string, GridNode>,
  endKey: string
): readonly WorldPoint[] {
  const route: WorldPoint[] = [];
  let currentKey: string | undefined = endKey;

  while (currentKey) {
    const node = nodes.get(currentKey);
    if (!node) break;
    route.push({ x: node.x, y: node.y });
    currentKey = cameFrom.get(currentKey);
  }

  return route.reverse();
}

function findGridRoute(
  start: WorldPoint,
  end: WorldPoint,
  obstacles: readonly RouteObstacle[],
  clearance: number,
  width: number,
  height: number
): readonly WorldPoint[] | null {
  if (routeSegmentClear(start, end, obstacles, clearance)) return [start, end];

  const columns = Math.max(1, Math.ceil(width / GRID_SIZE));
  const rows = Math.max(1, Math.ceil(height / GRID_SIZE));
  const startNode = { ...closestGridNode(start, columns, rows), ...start };
  const endNode = { ...closestGridNode(end, columns, rows), ...end };
  const open = new MinPriorityQueue();
  const nodes = new Map<string, GridNode>();
  const cameFrom = new Map<string, string>();
  const cost = new Map<string, number>();
  const estimate = new Map<string, number>();
  const closed = new Set<string>();
  // Obstacles and clearance are fixed throughout this synchronous search.
  // A rejected node can be encountered from up to eight neighbors.
  const pointAvailability = new Uint8Array(columns * rows);
  const startKey = key(startNode.column, startNode.row);
  const endKey = key(endNode.column, endNode.row);
  const startEstimate = distance(startNode, endNode);

  nodes.set(startKey, startNode);
  cost.set(startKey, 0);
  estimate.set(startKey, startEstimate);
  open.push({ key: startKey, priority: startEstimate });

  while (open.size > 0) {
    const entry = open.pop();
    if (!entry || closed.has(entry.key)) continue;
    if (entry.priority > (estimate.get(entry.key) ?? Infinity)) continue;

    const current = nodes.get(entry.key);
    if (!current) continue;
    if (entry.key === endKey) {
      const middle = reconstructRoute(cameFrom, nodes, endKey);
      return [start, ...middle.slice(1, -1), end];
    }

    closed.add(entry.key);
    for (const neighbor of neighbors(current, columns, rows)) {
      const neighborKey = key(neighbor.column, neighbor.row);
      if (closed.has(neighborKey)) continue;
      const next = neighborKey === endKey ? endNode : neighbor;
      const tentative = (cost.get(entry.key) ?? Infinity) + distance(current, next);
      if (tentative >= (cost.get(neighborKey) ?? Infinity)) continue;
      const cell = neighbor.row * columns + neighbor.column;
      let availability = pointAvailability[cell];
      if (!availability) {
        availability = pointClear(next, obstacles, clearance) ? 1 : 2;
        pointAvailability[cell] = availability;
      }
      if (availability === 2) continue;
      if (!routeSegmentClear(current, next, obstacles, clearance)) continue;

      const priority = tentative + distance(next, endNode);
      cameFrom.set(neighborKey, entry.key);
      nodes.set(neighborKey, next);
      cost.set(neighborKey, tentative);
      estimate.set(neighborKey, priority);
      open.push({ key: neighborKey, priority });
    }
  }

  return null;
}

function simplifyRoute(
  route: readonly WorldPoint[],
  obstacles: readonly RouteObstacle[],
  clearance: number
): readonly WorldPoint[] {
  if (route.length <= 2) return route;

  const result: WorldPoint[] = [route[0]!];
  let anchor = 0;

  while (anchor < route.length - 1) {
    let candidate = route.length - 1;
    while (
      candidate > anchor + 1 &&
      !routeSegmentClear(route[anchor]!, route[candidate]!, obstacles, clearance)
    ) {
      candidate -= 1;
    }
    result.push(route[candidate]!);
    anchor = candidate;
  }

  return result;
}

function routeSegmentsClear(
  points: readonly WorldPoint[],
  obstacles: readonly RouteObstacle[],
  clearance: number
): boolean {
  for (let index = 1; index < points.length; index += 1) {
    if (!routeSegmentClear(points[index - 1]!, points[index]!, obstacles, clearance)) return false;
  }
  return true;
}

function routeCost(points: readonly WorldPoint[]): number {
  let total = 0;
  for (let index = 1; index < points.length; index += 1) {
    total += distance(points[index - 1]!, points[index]!);
  }
  return total;
}

/** Work orders only choose a destination; every candidate uses the point planner. */
export function planWorkApproachRoute(
  options: Omit<PointRoutePlanningOptions, 'target'>,
  center: WorldPoint,
  range: number,
  preferred: WorldPoint,
  avoidApproach?: WorldPoint
): readonly WorldPoint[] {
  const baseAngle = Math.atan2(preferred.y - center.y, preferred.x - center.x);
  const candidates: RouteCandidate[] = [];
  for (let index = 0; index < APPROACH_SAMPLES; index += 1) {
    const alternating = index === 0 ? 0 : Math.ceil(index / 2) * (index % 2 === 0 ? -1 : 1);
    const angle = baseAngle + alternating * ((Math.PI * 2) / APPROACH_SAMPLES);
    const target = workPointFromDirection(center, 0, range, {
      x: Math.cos(angle),
      y: Math.sin(angle),
    });
    if (target.x <= 0 || target.y <= 0 || target.x >= options.width || target.y >= options.height)
      continue;
    if (avoidApproach && distance(target, avoidApproach) < 24) continue;
    const plan = planPointRoute({ ...options, target });
    if (plan.compromised || plan.route.length < 2) continue;
    candidates.push({ points: plan.route, cost: routeCost(plan.route) });
    if (candidates.length >= MAX_ROUTE_CANDIDATES) break;
  }
  candidates.sort((a, b) => a.cost - b.cost);
  return candidates[0]?.points.map((point) => ({ ...point })) ?? [];
}

export function planMiningApproachRoute(options: RoutePlanningOptions): readonly WorldPoint[] {
  return planWorkApproachRoute(
    {
      ...options,
      asteroids: [
        ...options.asteroids.filter((body) => body.id !== options.target.id),
        { ...options.target, routeBlocking: true },
      ],
    },
    options.target.position,
    workSurfaceDistance(options.target.radius, options.surfaceDistance ?? 120),
    options.preferredApproach ?? options.start,
    options.avoidApproach
  );
}

export function planPointRoute(options: PointRoutePlanningOptions): PointRoutePlan {
  const ordinary = planGeometricPointRoute(options);
  if (!ordinary.route.length) return recoverEmptyPointRoute(options, ordinary);
  const first = ordinary.route[1];
  if (!options.entryMotion || !first) return ordinary;
  if (ordinary.compromised || options.previewDirectEntry)
    return considerOffsetRoute(options, ordinary);
  const entry = routeEntryBrakingPoint(options.start, first, options.entryMotion);
  if (!entry || !safeRouteEntry(options, entry)) return considerOffsetRoute(options, ordinary);
  const continuation = planGeometricPointRoute({ ...options, start: entry });
  if (continuation.compromised || continuation.route.length < 2) return ordinary;
  const route = [options.start, ...continuation.route];
  return routeCornerRequiresStop(route, 1)
    ? { route: roundedMotionRoute(options, route, false, true), compromised: false }
    : considerOffsetRoute(options, ordinary);
}

function recoverEmptyPointRoute(
  options: PointRoutePlanningOptions,
  failed: PointRoutePlan
): PointRoutePlan {
  const present = presentGeometryRoute(options, failed);
  if (present.route.length || !options.entryMotion || options.minimumClearance === undefined)
    return present;
  return planClearanceDeparture(options, present);
}

function planClearanceDeparture(
  options: PointRoutePlanningOptions,
  failed: PointRoutePlan
): PointRoutePlan {
  const clearance = options.minimumClearance!;
  const obstacles = options.asteroids.filter((rock) => rock.routeBlocking);
  if (!pointClear(options.target, obstacles, clearance)) return failed;
  if (pointClear(options.start, obstacles, clearance)) return failed;
  const candidates = departureCandidates(options, obstacles, clearance);
  for (const start of candidates.slice(0, 3)) {
    const continuation = planGeometricPointRoute({
      ...options,
      start,
      clearance,
      predictionSeconds: 0,
    });
    if (continuation.route.length >= 2)
      return { route: [options.start, ...continuation.route], compromised: true };
  }
  return failed;
}

function departureCandidates(
  options: PointRoutePlanningOptions,
  obstacles: readonly RouteObstacle[],
  clearance: number
): WorldPoint[] {
  const points: WorldPoint[] = [];
  const heading = Math.atan2(
    options.target.y - options.start.y,
    options.target.x - options.start.x
  );
  for (const length of [48, 96, 192]) {
    for (let index = 0; index < 16; index += 1) {
      const angle = heading + (index * Math.PI) / 8;
      const point = {
        x: options.start.x + Math.cos(angle) * length,
        y: options.start.y + Math.sin(angle) * length,
      };
      if (point.x < 0 || point.y < 0 || point.x > options.width || point.y > options.height)
        continue;
      if (!pointClear(point, obstacles, clearance)) continue;
      if (routeSegmentClear(options.start, point, obstacles, clearance)) points.push(point);
    }
    if (points.length >= 3) break;
  }
  return points.sort((a, b) => distance(a, options.target) - distance(b, options.target));
}

function presentGeometryRoute(
  options: PointRoutePlanningOptions,
  failed: PointRoutePlan
): PointRoutePlan {
  if (
    !options.entryMotion ||
    options.minimumClearance === undefined ||
    !(options.predictionSeconds && options.predictionSeconds > 0)
  )
    return failed;
  const currentOptions = { ...options, predictionSeconds: 0 };
  const current = planGeometricPointRoute(currentOptions);
  if (!current.route.length) return failed;
  return {
    route: roundedMotionRoute(currentOptions, current.route, true),
    compromised: true,
  };
}

function pointRouteObstacles(options: PointRoutePlanningOptions): readonly RouteObstacle[] {
  return predictedObstacles(
    options.asteroids.filter((rock) => rock.routeBlocking),
    options.predictionSeconds ?? 0
  );
}

function considerOffsetRoute(
  options: PointRoutePlanningOptions,
  ordinary: PointRoutePlan
): PointRoutePlan {
  const route = preferredOffsetRoute(
    ordinary.route,
    options.entryMotion!,
    pointRouteObstacles(options),
    options.clearance,
    options.width,
    options.height
  );
  if (route !== ordinary.route) return { route, compromised: ordinary.compromised };
  return { ...ordinary, route: roundedMotionRoute(options, route, ordinary.compromised) };
}

function roundedMotionRoute(
  options: PointRoutePlanningOptions,
  route: readonly WorldPoint[],
  compromised: boolean,
  preserveFirstStop = false
): readonly WorldPoint[] {
  return roundedEntryRoute(
    route,
    options.entryMotion!,
    pointRouteObstacles(options),
    compromised ? (options.minimumClearance ?? options.clearance) : options.clearance,
    options.width,
    options.height,
    preserveFirstStop,
    options.previewEntryLead === true
  );
}

function safeRouteEntry(options: PointRoutePlanningOptions, entry: WorldPoint): boolean {
  if (entry.x < 0 || entry.y < 0 || entry.x > options.width || entry.y > options.height)
    return false;
  const obstacles = pointRouteObstacles(options);
  return routeSegmentClear(options.start, entry, obstacles, options.clearance);
}

function planGeometricPointRoute(options: PointRoutePlanningOptions): PointRoutePlan {
  const target = {
    x: Math.max(0, Math.min(options.width, options.target.x)),
    y: Math.max(0, Math.min(options.height, options.target.y)),
  };
  const obstacles = pointRouteObstacles(options);
  const clearances = [
    options.clearance,
    options.clearance * 0.72,
    options.clearance * 0.45,
    options.clearance * 0.2,
    0,
  ];
  const minimum = Math.min(options.clearance, options.minimumClearance ?? 0);
  const attempts = [...new Set(clearances.map((clearance) => Math.max(minimum, clearance)))];

  for (const clearance of attempts) {
    if (!pointClear(target, obstacles, clearance)) continue;
    const fast = fastFlankRoute(
      options.start,
      target,
      obstacles,
      clearance,
      options.width,
      options.height
    );
    const regularFastRoute = fast && routeSegmentsClear(fast, obstacles, clearance);
    const recoveryFastRoute =
      fast &&
      options.startRecoveryClearance !== undefined &&
      fast.length >= 2 &&
      !pointClear(options.start, obstacles, clearance) &&
      routeSegmentClear(fast[0]!, fast[1]!, obstacles, options.startRecoveryClearance) &&
      routeSegmentsClear(fast.slice(1), obstacles, clearance);
    if (fast && (regularFastRoute || recoveryFastRoute)) {
      return { route: fast, compromised: clearance < options.clearance * 0.99 };
    }
    {
      const points = planFieldPatrolRoute(
        options.start,
        target,
        obstacles.map((rock) => ({ ...rock, radius: localAsteroidContactRadius(rock) })),
        clearance
      );
      if (
        points.length &&
        points.every(
          (point) =>
            point.x >= 0 && point.x <= options.width && point.y >= 0 && point.y <= options.height
        )
      ) {
        return {
          route: [options.start, ...points],
          compromised: clearance < options.clearance * 0.99,
        };
      }
    }
    const raw = findGridRoute(
      options.start,
      target,
      obstacles,
      clearance,
      options.width,
      options.height
    );
    if (!raw) continue;

    const simplified = simplifyRoute(raw, obstacles, clearance);
    const rounded = options.entryMotion ? simplified : roundRoute(simplified);
    const route = routeSegmentsClear(rounded, obstacles, clearance) ? rounded : simplified;
    if (!routeSegmentsClear(route, obstacles, clearance)) continue;
    if (
      route.some(
        (point) => point.x < 0 || point.x > options.width || point.y < 0 || point.y > options.height
      )
    )
      continue;
    return { route, compromised: clearance < options.clearance * 0.99 };
  }

  // A blocked target or disconnected field is not a license to drive straight
  // through a body. Callers can retain their current position and retry later.
  return { route: [], compromised: true };
}
