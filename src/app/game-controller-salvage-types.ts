import type { PhysicalShipState } from '../core/physical-ship-state';
import type { DepotDeliveryQuote } from '../core/logistics-depot';
import type { HullCondition, HullScar } from '../core/hull-scars';
import type { ParallelNativeDuelSnapshot } from '../systems/combat/parallel-native-duels';
import type { SalvageNpcAttackArena } from './game-controller-salvage-attack';
import type { LocalPirateTraffic } from '../systems/npcs/npc-local-pirate-service';
import type { StrategicCombatBystander } from '../systems/combat/strategic-combat-bystander-types';
import type { AsteroidSecurityDrone } from '../systems/operations/asteroid-security-drone';
import type { StrategicCombatSnapshot } from '../systems/combat/strategic-combat-service';
import type { WreckClaimRegistry } from '../systems/operations/wreck-claim-registry';
import type { SalvageField, SectorSalvageEvent } from '../core/salvage-types';
import type { LocalAsteroid } from '../core/local-space-types';
import type { PlayerEconomyState } from '../core/economy-types';
import type { ShipDefinition } from '../core/ship-types';
import type { SystemLogService } from '../core/system-log-types';
import type { GameAudioService } from '../systems/audio/game-audio-service';
import type { WreckRecoveryObserver } from './game-controller-salvage-claims';
import type { WorldLocation, WorldPoint } from '../core/world-types';
import type { SalvageEconomyService } from '../systems/economy/salvage-economy-service';
import type { NpcEconomyService } from '../systems/economy/npc-economy-service';
import type { SectorNpcState } from '../core/npc-types';
import type {
  resolveShipRuntimeSetup,
  ShipComponentInventoryService,
  ShipRuntimeOptions,
} from '../systems/ships';
import type { createSalvageLocalSpaceService } from '../systems/salvage';
import type { DistressRammingState } from '../systems/salvage/distress-ramming-physics';
import type { DistressTowState } from '../systems/salvage/distress-tow-physics';
import type { NpcLocalSalvageService } from '../systems/npcs/npc-local-salvage-service';
import type { SalvageSpacePanel } from '../ui/salvage/salvage-space-panel';

export interface SalvageSceneController {
  getPlayerShip?(): PhysicalShipState;
  body(id: string): { position: WorldPoint; headingRadians: number; speed: number } | undefined;
  attackNpc(id: string, playerInitiated?: boolean): void;
  getField(): SalvageField;
  getCombatCondition(): HullCondition | undefined;
  beginDistressTow(event: SectorSalvageEvent): void;
  canAttachDistressTow(): boolean;
  updateSectorEvent(event: SectorSalvageEvent | null): void;
  beginDistressRepair(): void;
  tick(deltaSeconds: number): void;
  refresh(): void;
  finishCombat(snapshot: StrategicCombatSnapshot): void;
  destroy(): void;
}

export interface SalvageSceneOptions {
  readonly root: HTMLElement;
  readonly depotTrade?: {
    readonly quote: (capacity: number) => DepotDeliveryQuote;
    readonly unload: (capacity: number) => DepotDeliveryQuote | null;
  };
  readonly ship: ShipDefinition;
  readonly seed: number;
  readonly location: WorldLocation;
  readonly economy: SalvageEconomyService;
  readonly npcEconomy: NpcEconomyService;
  readonly sectorNpcs: readonly SectorNpcState[];
  readonly wreckClaims: WreckClaimRegistry;
  readonly getCurrentDay: () => number;
  readonly player: PlayerEconomyState;
  readonly componentInventory: ShipComponentInventoryService;
  readonly runtimeOptions?: ShipRuntimeOptions;
  readonly currentHullHp?: number;
  readonly hullScars?: readonly HullScar[];
  readonly log: SystemLogService;
  readonly audio: GameAudioService;
  readonly onReturnToStarMap: () => void;
  readonly selectedNpcId?: string | null;
  readonly onSelectNpc?: (id: string | null) => void;
  readonly onAttackNpc?: (
    id: string,
    arena: SalvageNpcAttackArena,
    playerInitiated?: boolean
  ) => void;
  readonly getFieldDuels?: () => readonly StrategicCombatSnapshot[];
  readonly escapedFieldShipIds?: () => ReadonlySet<string>;
  readonly getFleet?: () => ParallelNativeDuelSnapshot | null;
  readonly getCombat?: () => StrategicCombatSnapshot | null;
  readonly resolveDrone?: (field: SalvageField) => AsteroidSecurityDrone;
  readonly onWreckRecovery?: WreckRecoveryObserver;
  readonly onClaimScan?: (
    field: SalvageField,
    drone: AsteroidSecurityDrone,
    seconds: number
  ) => void;
  readonly resolvePirateTraffic?: (field: SalvageField) => LocalPirateTraffic;
  readonly onFreighterExit?: (npc: SectorNpcState) => void;
  readonly getNpcCombats?: () => readonly StrategicCombatSnapshot[];
  readonly onPirateAttack?: (
    field: SalvageField,
    pirateId: string,
    targetId: string,
    piratePosition: WorldPoint,
    targetPosition: WorldPoint
  ) => boolean;
  readonly onDroneAttack?: (
    field: SalvageField,
    pirateId: string,
    piratePosition: WorldPoint,
    dronePosition: WorldPoint
  ) => boolean;
  readonly onCombatTrafficImpulses?: (
    field: SalvageField,
    bodies: readonly LocalAsteroid[]
  ) => void;
  readonly onCombatBystanders?: (
    field: SalvageField,
    bystanders: readonly StrategicCombatBystander[]
  ) => void;
  readonly field?: SalvageField;
  readonly playerStart?: WorldPoint;
  readonly spawnPositions?: ReadonlyMap<string, WorldPoint>;
  readonly onSyncCombatWrecks?: (field: SalvageField) => void;
  readonly onLeaveField?: (field: SalvageField) => void;
  readonly sectorEvent?: SectorSalvageEvent | null;
  readonly onDiagnoseDistress?: (eventId: string) => void;
  readonly onPodExit?: (id: string, rescued: boolean) => void;
  readonly onBoardWreck?: (wreckId: string) => void;
  readonly onRepairDistress?: (eventId: string) => void;
  readonly onTowDistress?: (eventId: string) => void;
  readonly onEvacuateDistress?: (eventId: string) => void;
  readonly onSectorEventResolved?: (
    eventId: string,
    outcome: 'recovered' | 'destroyed' | 'cleared'
  ) => void;
  readonly isCombatActive?: () => boolean;
  readonly onCombatTactic?: (tactic: 'fight' | 'kite' | 'flee' | 'minefield') => void;
  readonly onCombatGrapple?: () => void;
}

export type SalvageLocalService = ReturnType<typeof createSalvageLocalSpaceService>;
interface SalvageSceneState {
  selectedNpcId: string | null;
  sectorEventResolved: boolean;
  activeSectorEvent: SectorSalvageEvent | null;
  distressTow: DistressTowState | null;
  distressRamming: DistressRammingState | null;
  distressRepairing: boolean;
  panel: SalvageSpacePanel | null;
}
export interface SalvageSceneRuntime {
  readonly options: SalvageSceneOptions;
  readonly runtime: ReturnType<typeof resolveShipRuntimeSetup>;
  readonly field: SalvageField;
  readonly service: SalvageLocalService;
  readonly npcSalvage: NpcLocalSalvageService;
  readonly pirates: LocalPirateTraffic;
  readonly drone: AsteroidSecurityDrone;
  readonly state: SalvageSceneState;
}
