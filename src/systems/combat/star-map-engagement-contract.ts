import type { RaidTarget } from '../npcs/npc-raid-risk';
import type { CombatVisualAsteroid } from './strategic-combat-types';
import type { LocalAsteroid } from '../../core/local-space-types';
import type { StrategicCombatBystander } from './strategic-combat-bystander-types';
import type { FieldWitness } from './career-fleet-encounter';
import type { ParallelNativeDuels } from './parallel-native-duels';
import type { CustomsChaseProgress, SectorNpcState } from '../../core/npc-types';
import type { BoardingOutcome } from '../../core/boarding-types';
import type { ShipDefinition } from '../../core/ship-types';
import type { WorldMap } from '../../core/world-types';
import type { NavigationService } from '../navigation';
import type { NpcSectorService } from '../npcs/npc-sector-service';
import type {
  StrategicCombatService,
  StrategicCombatantSetup,
  StrategicCombatArenaOptions,
  StrategicCombatSnapshot,
} from './strategic-combat-service';

export interface StarMapEngagementService {
  playerRaidTarget?(): RaidTarget;
  patrolDistress(): { attackerId: string; targetId: string }[];
  interceptRaid(id: string, targetId: string): boolean;
  attackNpc(npcId: string): boolean;
  pursueCustomsNpc(
    patrol: SectorNpcState,
    target: SectorNpcState,
    resist: boolean,
    onFinished: (outcome: 'caught' | 'escaped' | 'resisted' | 'interrupted') => void,
    progress?: CustomsChaseProgress,
    resume?: boolean
  ): boolean;
  engageNpcNow(npcId: string, playerInitiated?: boolean): boolean;
  pursueCustomsPlayer(
    patrolId: string,
    onFinished: (outcome: 'caught' | 'escaped' | 'interrupted') => void,
    progress?: CustomsChaseProgress,
    resume?: boolean
  ): boolean;
  customsPlayerPursuitActive(): boolean;
  engagePirateAmbush?(npcIds: readonly string[], locationId: string): boolean;
  engageNpcInArena(
    npcId: string,
    arena: StrategicCombatArenaOptions,
    playerInitiated?: boolean
  ): boolean;
  engageNpcsInArena(
    attackerId: string,
    defenderId: string,
    arena: StrategicCombatArenaOptions
  ): boolean;
  syncPlayerPursuitTarget(): void;
  tick(deltaSeconds: number): void;
  activePlayerCombat(): StrategicCombatService | null;
  activePlayerFleet(): ParallelNativeDuels | null;
  /** Explicit player command to attack an already enrolled ship, including a neutral one. */
  attackActiveFleetTarget(npcId: string): boolean;
  escapedFieldShipIds(): ReadonlySet<string>;
  fieldCombat(
    locationId: string,
    seed: number,
    bystanders?: readonly StrategicCombatBystander[]
  ): StrategicCombatSnapshot | null;
  /** Lightweight ownership query; does not serialize combat state. */
  hasFieldCombat?(locationId: string, seed: number): boolean;
  syncFieldCombatTraffic?(locationId: string, seed: number, bodies: readonly LocalAsteroid[]): void;
  registerFieldCombatWreck(
    locationId: string,
    seed: number,
    destroyedId: string,
    body: CombatVisualAsteroid
  ): void;
  removeFieldCombatWrecks(ids: ReadonlySet<string>): void;
  finishedFieldCombatSnapshots(): readonly StrategicCombatSnapshot[];
  activeNpcCombatSnapshots(): readonly StrategicCombatSnapshot[];
  activePlayerEnemy(): SectorNpcState | null;
  finishPlayerCombat(boardingOutcome?: BoardingOutcome): void;
  restorePlayerCareerCombat(combat: StrategicCombatService, enemyId: string): void;
}

export interface StarMapEngagementOptions {
  readonly fieldWitness?: FieldWitness;
  readonly inStarMap?: () => boolean;
  readonly fieldOwnsContact?: (npc: SectorNpcState) => boolean;
  readonly mayInitiateAttack?: (npc: SectorNpcState) => boolean;
  /** Restricts attacks on the player only; NPC battles remain independent. */
  readonly mayInterceptPlayer?: (npc: SectorNpcState) => boolean;
  readonly protectsNpc?: (attacker: SectorNpcState, defender: SectorNpcState) => boolean;
  readonly patrolOnDuty?: () => boolean;
  readonly onPlayerAttack?: (npc: SectorNpcState) => void;
  readonly onPlayerVictory?: (id: string) => void;
  readonly onPlayerCombatEnded?: (enemyId: string, captured: boolean) => void;
  /** Optional diagnostics; not involved in combat decisions. */
  readonly onNpcFleetStarted?: () => void;
  readonly onNpcFleetFinished?: () => void;
  /** All newly destroyed NPC fleet actors, in local fields and sector encounters. */
  readonly onFieldFleetLosses?: (
    snapshot: StrategicCombatSnapshot,
    losses: readonly StrategicCombatSnapshot['attacker'][],
    locationId: string
  ) => void;
  readonly onNpcCombatEnded?: (
    snapshot: StrategicCombatSnapshot,
    attacker: SectorNpcState,
    defender: SectorNpcState
  ) => void;
  readonly navigation: NavigationService;
  readonly world?: () => WorldMap;
  readonly isPlayerInCampaignSystem?: () => boolean;
  readonly playerProtectedFromPirate?: (npc: SectorNpcState) => boolean;
  readonly sectorNpcs: NpcSectorService;
  readonly getPlayerShip: () => ShipDefinition;
  readonly getPlayerCombatant: () => StrategicCombatantSetup;
  readonly log: (message: string) => void;
}
