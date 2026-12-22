import type { CrewDefinition } from './crew-types';
import type { NpcEconomyState } from './economy-types';
import type { ShipComponentType, ShipRole } from './ship-types';
import type { WorldPoint } from './world-types';
import type { PhysicalShipState } from './physical-ship-state';
import type { InertialNavigationCheckpoint } from './inertial-navigation-types';

export type NpcJob = 'freighter' | 'miner' | 'salvager' | 'patrol' | 'pirate';
export type NpcFactionId = 'civilian' | 'pirates' | 'pirates2';
export type NpcTravelProfile = 'fast' | 'balanced' | 'safe';
export type NpcWorkRiskPreference = 'safe' | 'risky';
export type NpcCombatTargetKind = 'player' | 'npc';
export type NpcCombatMovementMode = 'pursue' | 'flee' | 'engaged';

export interface NpcWorkEventRecord {
  readonly kind: 'mining' | 'salvage';
  readonly title: string;
  readonly choiceId: string;
  readonly risk: 'safe' | 'controlled' | 'risky' | 'high_risk';
  readonly resultText: string;
}

export interface NpcOrbitState {
  readonly locationId: string;
  readonly center: WorldPoint;
  angleRadians: number;
  anchorAngleRadians?: number;
  driftSeconds?: number;
  readonly radius: number;
}

export interface NpcTravelState {
  readonly finalTargetId: string;
  targetLocationId: string;
  readonly routePoints: readonly { readonly x: number; readonly y: number }[];
  readonly routeDistance: number;
  distanceTravelled: number;
  readonly fuelRequired: number;
  readonly profile: NpcTravelProfile;
  readonly refuelStops: readonly string[];
  /** Latest quantized pressure fingerprint and rate-limited live-route adjustment. */
  dangerSignature?: string;
  replanCooldown?: number;
}

/** Persisted progress for customs-owned strategic chases using the existing chase clock. */
export interface CustomsChaseProgress {
  initialDistance: number;
  elapsedSeconds?: number;
  idleSeconds?: number;
  bestDistance?: number;
}

export interface NpcCustomsPursuit {
  readonly patrolId: string;
  readonly resist: boolean;
  readonly evidence: readonly { readonly id: string; readonly qty: number }[];
  readonly progress: CustomsChaseProgress;
  phase: 'pursuit' | 'combat';
}

export interface NpcCombatMovementState extends PhysicalShipState {
  mode: NpcCombatMovementMode;
  navigationCheckpoint?: InertialNavigationCheckpoint;
  navigationMode?: NpcCombatMovementMode;
  readonly targetKind: NpcCombatTargetKind;
  readonly targetId: string;
  readonly speed: number;
}

export type NpcInstalledComponents = Partial<Record<ShipComponentType, string[]>>;

export interface SectorNpcState extends NpcEconomyState {
  readonly name: string;
  readonly job: NpcJob;
  shipId: string;
  /** Assigned crew definitions, including the captain; initially identical skills and gear. */
  npcCrew?: readonly CrewDefinition[];
  fuel: number;
  fuelCapacity: number;
  fuelUse: number;
  hullHp: number;
  hullMaxHp: number;
  aggression: number;
  factionId?: NpcFactionId;
  pirate?: boolean;
  pirateMark?: 'broken-spear' | 'black-tide';
  /** Physical pirate archetype; not a virtual combat difficulty multiplier. */
  pirateClass?: 'raider' | 'reaver' | 'marauder';
  pirateHuntZoneId?: string;
  pirateHuntCycles?: number;
  /** Risk traders use the same physical cargo and travel economy as other freighters. */
  smuggler?: boolean;
  smugglingConcealment?: number;
  smugglingPursuit?: NpcCustomsPursuit;
  smugglingSuspicion?: number;
  smugglingProtectionFaction?: 'pirates' | 'pirates2';
  smugglingInspections?: number;
  smugglingConfiscated?: number;
  smugglingFinesPaid?: number;
  smugglingUnpaidFines?: number;
  smugglingEscapes?: number;
  smugglingProtectionFees?: number;
  /** Timers live on the NPC so Career Save captures them with the sector fleet. */
  smugglingPatrolElapsedSeconds?: number;
  smugglingLastArrivalId?: string;
  smugglingInspectionCooldownSeconds?: number;
  pirateLootRevenue?: number;
  pirateLootUnitsSold?: number;
  pirateOperatingExpenses?: number;
  combatRecoverySeconds?: number;
  combatRecoveryLocationId?: string;
  combatDefeats?: number;
  workRiskPreference: NpcWorkRiskPreference;
  lastWorkEvent?: NpcWorkEventRecord;
  activityId: string;
  activity: string;
  successfulRuns: number;
  installedComponents?: NpcInstalledComponents;
  salvageComponents?: { type: ShipComponentType; componentId: string }[];
  salvageEventId?: string;
  componentUpgradeCount?: number;
  hullUpgradeCount?: number;
  lastHullUpgradeRun?: number;
  retiredUntilDay?: number;
  insolventSinceDay?: number;
  refinancingCredits?: number;
  replacementGeneration?: number;
  replacementCapitalSpent?: number;
  tradeCharter?: 'independent' | 'veylan' | 'mercator';
  lastComponentUpgradeRun?: number;
  travel?: NpcTravelState;
  orbit?: NpcOrbitState;
  combatMovement?: NpcCombatMovementState;
}

export function npcJobShipRole(job: NpcJob): ShipRole {
  if (job === 'freighter') return 'freighter';
  if (job === 'miner') return 'mining';
  if (job === 'salvager') return 'salvage';
  return 'patrol';
}

/** Shared NPC proficiency for spaceflight, crew assignment and boarding. */
export function npcCombatSkill(npc: Pick<SectorNpcState, 'aggression'>): number {
  return Number.isFinite(npc.aggression) ? Math.min(90, 35 + npc.aggression * 0.5) : 0;
}
