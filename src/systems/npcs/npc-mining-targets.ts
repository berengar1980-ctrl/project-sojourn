import { workerAtAssignment, workerCargoFull } from './npc-worker-primitives';
export { cargoUsed, chooseEventChoice } from './npc-worker-primitives';
import { stableHash as hashId } from '../../core/stable-hash';
import { distance } from '../../core/field-geometry';
import type { FieldRouteState, FieldRouteObstacle } from '../navigation/field-ship-routing';
import { npcOperationalRoleAllowed } from '../operations/ship-operation-permissions';
import type { LocalAsteroid, LocalShipState } from '../../core/local-space-types';

import type { ShipDefinition } from '../../core/ship-types';

import type { SectorNpcState } from '../../core/npc-types';

import type { WorldPoint } from '../../core/world-types';
import {
  applyShipVelocityCommand,
  turnShipTowardHeading,
  type ShipFlightBounds,
  type ShipFlightPerformance,
} from '../../core/ship-flight-physics';
import type { ManeuveringShipControls } from '../../core/physical-ship-state';
import type { MiningEventCheckpoint } from '../local-space/mining-event-checkpoint';
import type { PhysicalShipState } from '../../core/physical-ship-state';
import { workPointFromDirection } from '../local-space/local-space-navigation';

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
  readonly getPlayerShip?: () => ShipDefinition | undefined;
}

const ENTRY_MARGIN = 18;

const EXIT_MARGIN = 90;

export const NPC_MINING_SURFACE_DISTANCE = 48;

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

e