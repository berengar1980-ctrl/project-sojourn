import {
  workerAtAssignment,
  rejectedWorkerTargets,
  type WorkerApproachRecovery,
} from './npc-worker-primitives';
import { planMiningApproachRoute } from '../local-space/local-space-navigation';
import { trafficRouteBodies } from '../navigation/field-traffic-obstacles';
import { endTrafficLeg } from '../navigation/field-traffic-priority';
export { cargoUsed, chooseEventChoice } from './npc-worker-primitives';
import { stableHash as hashId } from '../../core/stable-hash';
import { distance } from '../../core/field-geometry';
import type { FieldRouteState, FieldRouteObstacle } from '../navigation/field-ship-routing';
import { npcOperationalRoleAllowed } from '../operations/ship-operation-permissions';
import type { LocalAsteroid, LocalShipState } from '../../core/local-space-types';

import type { ShipDefinition } from '../../core/ship-types';

import type { SectorNpcState } from '../../core/npc-types';

import type { WorldPoint } from '../../core/world-types';
import { type ShipFlightBounds, type ShipFlightPerformance } from '../../core/ship-flight-physics';
import type { ManeuveringShipControls } from '../../core/physical-ship-state';
import type { MiningEventCheckpoint } from '../local-space/mining-event-checkpoint';
import type { PhysicalShipState } from '../../core/physical-ship-state';
import {
  FIELD_WORK_STANDOFF,
  FIELD_WORK_CLEARANCE,
  withinWorkRange,
  workPointFromDirection,
} from '../local-space/local-space-work-geometry';
import { advanceMiningFormation } from '../local-space/local-space-mining-formation';
import { getShipDefinition } from '../ships/ship-registry';
import { shipShieldGeometry } from '../../core/ship-contact-geometry';

export type LocalNpcMiningPhase = 'entering' | 'approaching' | 'scanning' | 'mining' | 'exiting';

/** Real NPC ore extraction event; the player tractor renderer visualizes collection. */
export interface NpcOreCollection {
  readonly resourceId: string;
  remainingSeconds: number;
  readonly durationSeconds: number;
}

export interface LocalNpcMinerState extends PhysicalShipState {
  readonly npcId: string;
  readonly name: string;
  readonly shipId: string;
  readonly speed: number;
  routeState?: FieldRouteState;
  workRecovery?: WorkerApproachRecovery;
  phase: LocalNpcMiningPhase;
  targetAsteroidId: string | null;
  laserActive: boolean;
  scanProgress: number;
  readonly entryPoint: WorldPoint;
  exitPoint: WorldPoint;
  miningAccumulator: number;
  oreCollection?: NpcOreCollection;
}

export interface LocalMinerCheckpoint {
  readonly version: 1;
  readonly locationId: string;
  readonly seed: number;
  readonly width: number;
  readonly height: number;
  readonly ships: readonly LocalNpcMinerState[];
  readonly combatReturns: readonly (readonly [string, WorldPoint])[];
  readonly events: readonly (readonly [string, MiningEventCheckpoint])[];
}

export interface NpcLocalMiningService {
  exportState(): LocalMinerCheckpoint;
  readonly ships: readonly LocalNpcMinerState[];
  syncCombatPose(
    npcId: string,
    position: WorldPoint,
    headingRadians: number,
    velocity: WorldPoint,
    maneuvering?: Partial<ManeuveringShipControls>
  ): void;
  tick(deltaSeconds: number, combatantId?: string): void;
}

export interface NpcLocalMiningOptions {
  readonly locationId: string;
  readonly seed?: number;
  readonly width: number;
  readonly height: number;
  readonly miners: readonly SectorNpcState[];
  readonly dynamicRoster?: boolean;
  readonly initialPosition?: (id: string) => WorldPoint | undefined;
  /** Disable internal contact solving when a shared world handles all NPC collisions. */
  readonly resolveLocalCollisions?: boolean;
  /** Optional live ships to include in the same route planner as asteroid obstacles. */
  readonly getTrafficObstacles?: (npcId: string) => readonly FieldRouteObstacle[];
  readonly getAsteroids: () => readonly LocalAsteroid[];
  readonly mine: (
    npc: SectorNpcState,
    resourceId: string,
    requested: number,
    asteroidId?: string
  ) => number;
  readonly fundMiningBonus?: (asteroidId: string, resourceId: string, amount: number) => number;
  readonly onAsteroidScanned?: (npc: SectorNpcState, asteroid: LocalAsteroid) => void;
  readonly onAsteroidMined?: (
    npc: SectorNpcState,
    asteroid: LocalAsteroid,
    resourceId: string,
    amount: number
  ) => void;
  readonly depart: (npc: SectorNpcState) => boolean;
  readonly playerShip?: ShipDefinition;
  readonly getPlayerShipState?: () => LocalShipState | undefined;
  readonly getPlayerShieldActive?: () => boolean;
  readonly getPlayerShip?: () => ShipDefinition | undefined;
}

const ENTRY_MARGIN = 18;

const EXIT_MARGIN = 90;

export const NPC_MINING_SURFACE_DISTANCE = FIELD_WORK_STANDOFF;
export const MINING_APPROACH_CLEARANCE = FIELD_WORK_CLEARANCE;

export const FLIGHT_SPEED = 92;

export { WORKER_SCAN_SECONDS as SCAN_SECONDS } from './npc-worker-primitives';

export const MINING_CYCLE_SECONDS = 1.15;

export const MINING_AMOUNT = 4;

export { stableHash as hashId } from '../../core/stable-hash';

export function edgePoint(id: string, width: number, height: number, outside = false): WorldPoint {
  const hash = hashId(id);
  const side = hash % 4;
  const t = ((hash >>> 3) % 1000) / 1000;
  const margin = outside ? EXIT_MARGIN : ENTRY_MARGIN;
  if (side === 0) return { x: outside ? -margin : margin, y: height * (0.15 + t * 0.7) };
  if (side === 1) return { x: width - (outside ? -margin : margin), y: height * (0.15 + t * 0.7) };
  if (side === 2) return { x: width * (0.15 + t * 0.7), y: outside ? -margin : margin };
  return { x: width * (0.15 + t * 0.7), y: height - (outside ? -margin : margin) };
}

export function chooseAsteroid(
  npc: SectorNpcState,
  asteroids: readonly LocalAsteroid[],
  occupied: ReadonlySet<string>,
  knownOnly = false
): LocalAsteroid | null {
  const preferred = asteroids.filter(
    (asteroid) =>
      asteroid.kind === 'resource' &&
      !occupied.has(asteroid.id) &&
      (!knownOnly || asteroid.scanLevel === 'analyzed') &&
      asteroid.deposits.some(
        (deposit) =>
          deposit.oreRemaining > 0 &&
          (npc.workResourceIds.length === 0 || npc.workResourceIds.includes(deposit.resourceId))
      )
  );
  const fallback = asteroids.filter(
    (asteroid) =>
      asteroid.kind === 'resource' &&
      !occupied.has(asteroid.id) &&
      asteroid.deposits.some((deposit) => deposit.oreRemaining > 0)
  );
  const stocked = preferred.length > 0 ? preferred : fallback;
  const slow = stocked.filter(
    (rock) => Math.hypot(rock.physics?.velocity.x ?? 0, rock.physics?.velocity.y ?? 0) <= 15
  );
  const pool = slow.length ? slow : stocked;
  if (pool.length === 0) return null;
  return (
    [...pool].sort(
      (first, second) =>
        distance(first.position, { x: 2200, y: 1285 }) -
          distance(second.position, { x: 2200, y: 1285 }) || first.id.localeCompare(second.id)
    )[hashId(npc.id) % Math.min(8, pool.length)] ??
    pool[0] ??
    null
  );
}

/** Shared work-route planner, with one optional rejected berth for recovery. */
export function planMinerApproach(
  ship: LocalNpcMinerState,
  asteroid: LocalAsteroid,
  options: NpcLocalMiningOptions,
  avoidApproach?: WorldPoint
): boolean {
  const route = planMiningApproachRoute({
    start: ship.position,
    target: asteroid,
    surfaceDistance: NPC_MINING_SURFACE_DISTANCE,
    asteroids: [
      ...options.getAsteroids(),
      ...trafficRouteBodies(options.getTrafficObstacles?.(ship.npcId) ?? []),
    ],
    clearance: MINING_APPROACH_CLEARANCE,
    width: options.width,
    height: options.height,
    ...(avoidApproach ? { avoidApproach } : {}),
  });
  const endpoint = route[route.length - 1];
  if (!endpoint || route.length < 2) return false;
  ship.routeState = { target: { ...endpoint }, points: route, index: 1 };
  endTrafficLeg(ship);
  return true;
}

/** Try a bounded set of stocked, unreserved targets, never a known blocked berth. */
export function selectMinerWorkTarget(
  ship: LocalNpcMinerState,
  npc: SectorNpcState,
  options: NpcLocalMiningOptions,
  ships: readonly LocalNpcMinerState[],
  rejectedId?: string
): LocalAsteroid | null {
  const occupied = new Set(
    ships
      .filter((candidate) => candidate.npcId !== ship.npcId && candidate.targetAsteroidId)
      .map((candidate) => candidate.targetAsteroidId as string)
  );
  for (const id of rejectedWorkerTargets(ship)) occupied.add(id);
  if (rejectedId) occupied.add(rejectedId);
  const rocks = options.getAsteroids();
  for (let attempt = 0; attempt < 8; attempt++) {
    const asteroid = chooseAsteroid(npc, rocks, occupied, options.dynamicRoster);
    if (!asteroid) return null;
    if (planMinerApproach(ship, asteroid, options)) return asteroid;
    occupied.add(asteroid.id);
  }
  return null;
}

export function approachPoint(npcId: string, asteroid: LocalAsteroid): WorldPoint {
  const angle = ((hashId(npcId + ':' + asteroid.id) % 6283) / 1000) % (Math.PI * 2);
  return workPointFromDirection(asteroid.position, asteroid.radius, NPC_MINING_SURFACE_DISTANCE, {
    x: Math.cos(angle),
    y: Math.sin(angle),
  });
}

export function eligibleMiner(npc: SectorNpcState, locationId: string): boolean {
  // A full worker without a live local pose must still be admitted for departure.
  return npcOperationalRoleAllowed(npc, 'mining') && workerAtAssignment(npc, locationId);
}

/** Preserve the committed approach side while the target drifts within tolerance. */
export function miningApproachPoint(ship: LocalNpcMinerState, asteroid: LocalAsteroid): WorldPoint {
  const saved = ship.routeState?.target;
  const range = asteroid.radius + NPC_MINING_SURFACE_DISTANCE;
  if (!saved) return approachPoint(ship.npcId, asteroid);
  if (Math.abs(distance(saved, asteroid.position) - range) <= 12) return saved;
  return workPointFromDirection(asteroid.position, asteroid.radius, NPC_MINING_SURFACE_DISTANCE, {
    x: saved.x - asteroid.position.x,
    y: saved.y - asteroid.position.y,
  });
}

const WORK_RANGE_TOLERANCE = 16;

function minerWithinWorkRange(ship: LocalNpcMinerState, asteroid: LocalAsteroid): boolean {
  return withinWorkRange(
    ship.position,
    asteroid.position,
    asteroid.radius,
    NPC_MINING_SURFACE_DISTANCE,
    WORK_RANGE_TOLERANCE
  );
}

/** An actual settled work position can start scanning without hitting an exact point. */
export function minerReadyForWork(ship: LocalNpcMinerState, asteroid: LocalAsteroid): boolean {
  return (
    minerWithinWorkRange(ship, asteroid) &&
    distance(ship.position, asteroid.position) >=
      asteroid.radius + NPC_MINING_SURFACE_DISTANCE - 2 &&
    Math.hypot(
      ship.velocity.x - (asteroid.physics?.velocity.x ?? 0),
      ship.velocity.y - (asteroid.physics?.velocity.y ?? 0)
    ) <= 5
  );
}

/** Maintain working distance on the current side of a drifting asteroid. */
export function holdMinerWorkRange(
  ship: LocalNpcMinerState,
  rocks: readonly LocalAsteroid[],
  dt: number,
  performance?: ShipFlightPerformance,
  bounds?: ShipFlightBounds
): void {
  if (ship.phase !== 'scanning' && ship.phase !== 'mining') return;
  const rock = rocks.find((body) => body.id === ship.targetAsteroidId);
  if (!rock) return;
  const dx = ship.position.x - rock.position.x;
  const dy = ship.position.y - rock.position.y;
  const centerDistance = Math.hypot(dx, dy);
  if (!minerWithinWorkRange(ship, rock)) {
    ship.phase = 'approaching';
    ship.laserActive = false;
    ship.scanProgress = 0;
    delete ship.routeState;
    delete ship.oreCollection;
    return;
  }
  if (centerDistance === 0) return;
  const hold = workPointFromDirection(rock.position, rock.radius, NPC_MINING_SURFACE_DISTANCE, {
    x: dx,
    y: dy,
  });
  const definition = getShipDefinition(ship.shipId);
  advanceMiningFormation({
    ship,
    asteroid: rock,
    asteroids: rocks,
    holdOffset: { x: hold.x - rock.position.x, y: hold.y - rock.position.y },
    shieldRadiusX: definition ? shipShieldGeometry(definition).radiusX : 40,
    deltaSeconds: dt,
    ...(performance ? { performance } : {}),
    ...(bounds ? { bounds } : {}),
  });
}
