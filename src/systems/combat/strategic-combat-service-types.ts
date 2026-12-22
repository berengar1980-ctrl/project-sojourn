import type { OrdnanceFrame } from './fleet-ordnance';
import type { InertialPlanningBudget } from '../navigation/inertial-planning-budget';
import type { StrategicCombatBystander } from './strategic-combat-bystander-types';
import type { CareerStrategicCombatCheckpoint } from './strategic-combat-checkpoint-types';
import type {
  CombatLogEntry,
  CombatPoint,
  CombatTactic,
  CombatVisualAsteroid,
  StrategicCombatArenaOptions,
  StrategicCombatObstacle,
  StrategicCombatSide,
  StrategicCombatSnapshot,
  MutableCombatant,
} from './strategic-combat-types';

export interface StrategicCombatStatus {
  readonly attackerId: string;
  readonly defenderId: string;
  readonly winner: StrategicCombatSnapshot['winner'];
  readonly outcomeReason: StrategicCombatSnapshot['outcomeReason'];
  readonly boardingInitiator: StrategicCombatSnapshot['boardingInitiator'];
}

export interface FleetCombatContacts {
  readonly planningBudget?: InertialPlanningBudget;
  readonly elapsedSeconds: number;
  stationTarget?(shipId: string): CombatPoint | undefined;
  externalTarget?(shipId: string): boolean;
  isBoarding?(shipId: string): boolean;
  additionalBoardingHostiles?(shipId: string, targetId: string): number;
  claimActorTick?(shipId: string): boolean;
  claimRamImpact(firstId: string, secondId: string): boolean;
  claimHullContact(firstId: string, secondId: string): boolean;
  claimAsteroidImpact?(shipId: string, asteroidId: string): boolean;
  claimGrapple(firstId: string, secondId: string): boolean;
  resolveFleetBystander(ship: MutableCombatant, bystanderId: string): boolean;
}

export interface StrategicCombatService {
  exportCareerState(): CareerStrategicCombatCheckpoint;
  getSnapshot(): StrategicCombatSnapshot;
  getStatus(): StrategicCombatStatus;
  advance(deltaSeconds: number, contacts?: FleetCombatContacts): void;
  advanceOrdnance?(frame: OrdnanceFrame): void;
  getArena(): StrategicCombatArenaOptions;
  attachToFleet(obstacles: StrategicCombatObstacle[], asteroids: CombatVisualAsteroid[]): void;
  getCombatLog(): readonly CombatLogEntry[];
  tick(deltaSeconds: number): StrategicCombatSnapshot;
  setBystanders(ships: readonly StrategicCombatBystander[]): void;
  setTactic(side: StrategicCombatSide, tactic: CombatTactic): void;
  surrender(side: StrategicCombatSide): void;
  fireGrapple(side: StrategicCombatSide): boolean;
  fireWarningShot?(side: StrategicCombatSide): boolean;
  advanceWarningShot?(seconds: number): void;
  resumeAfterBoarding(): boolean;
  resolveNpcBoarding(bothDestroyed: boolean): void;
  getParallelActor?(side: StrategicCombatSide): MutableCombatant;
  /** Live player flight owner after fleet target/side changes; absent when no longer driving. */
  getPlayerFlightActor?(): MutableCombatant | undefined;
  /** Redirect an actor owned by this service while preserving its live state. */
  redirectParallelSupport?(opponent: MutableCombatant): boolean;
  redirectParallelActor?(side: StrategicCombatSide, opponent: MutableCombatant): boolean;
  setParallelDriver?(side: StrategicCombatSide): boolean;
  retargetParallelSurvivor?(
    side: StrategicCombatSide,
    opponent: MutableCombatant,
    orphaned?: boolean
  ): boolean;
}
