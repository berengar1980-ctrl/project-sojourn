import type { ShipComponentType } from './ship-types';

export type BoardingTeam = 'player' | 'enemy';
export type BoardingOutcome = 'active' | 'player_win' | 'enemy_win' | 'retreat';

export interface BoardingHex {
  readonly q: number;
  readonly r: number;
}

export interface BoardingDoor extends BoardingHex {
  readonly id: string;
}

export interface BoardingCoverEdge extends BoardingHex {
  readonly side: number;
}

/** Optional presentation-only module choices; tactical occupancy is unchanged. */
export interface BoardingWallVisual {
  readonly kind?: 'straight' | 'terminal' | 'corner_60' | 'corner_90' | 'corner_120' | 'door';
  readonly pipes?: boolean;
  readonly inlet?: 'left' | 'right';
  readonly turn?: number;
  readonly rotationDegrees?: number;
}

/** Orthogonal wall segment in the same world coordinates as the 3D scene. */
export interface BoardingDeckWall {
  readonly x1: number;
  readonly z1: number;
  readonly x2: number;
  readonly z2: number;
  readonly pipes: boolean;
  readonly doorId?: string;
}

export interface BoardingDeckBounds {
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
}

export interface BoardingMapDefinition {
  readonly id: string;
  readonly name: string;
  readonly columns: number;
  readonly rows: number;
  readonly walls: readonly string[];
  readonly doors: readonly BoardingDoor[];
  readonly cover: readonly BoardingCoverEdge[];
  readonly wallVisuals?: Readonly<Record<string, BoardingWallVisual>>;
  readonly floorStyle?: 'steel' | 'grate' | 'maintenance';
  readonly pillars?: readonly string[];
  readonly extraction?: BoardingHex;
  readonly enemyEntry?: BoardingHex;
  readonly deckBounds?: BoardingDeckBounds;
  readonly deckWalls?: readonly BoardingDeckWall[];
}

export interface BoardingWeaponProfile {
  readonly id: string;
  readonly name: string;
  readonly range: number;
  readonly hitBonus: number;
  readonly damage: number;
  readonly armorPenetration: number;
  readonly spread: number;
  readonly canSuppress: boolean;
  readonly meleeBonus?: number;
  readonly spreadMode?: 'cone';
  readonly piercing?: {
    readonly maxArmor: number;
    readonly bonusDamage: number;
  };
}

export interface BoardingMeleeProfile {
  readonly id: string;
  readonly name: string;
  readonly hitBonus: number;
  readonly damage: number;
  readonly armorPenetration: number;
}

export interface BoardingUnit {
  readonly id: string;
  readonly name: string;
  readonly portraitAssetUrl?: string | null;
  /** Optional cosmetic paint for local test squads; no armor-stat effect. */
  readonly armorColor?: string;
  readonly team: BoardingTeam;
  q: number;
  r: number;
  hp: number;
  withdrawn?: boolean;
  readonly maxHp: number;
  readonly armor: number;
  readonly rangedSkill: number;
  readonly meleeSkill: number;
  readonly weapon: BoardingWeaponProfile;
  readonly meleeWeapon: BoardingMeleeProfile;
  ap: number;
  combatUsed: boolean;
  suppressed: boolean;
  overwatch: boolean;
  overwatchTarget: BoardingHex | null;
  holdingCover: boolean;
  reactionUsed: boolean;
  rangedActions: number;
  meleeActions: number;
}

export interface BoardingUnitTemplate {
  readonly id: string;
  readonly name: string;
  readonly portraitAssetUrl?: string | null;
  /** Optional cosmetic paint for local test squads; no armor-stat effect. */
  readonly armorColor?: string;
  readonly team: BoardingTeam;
  readonly hp?: number;
  readonly maxHp?: number;
  readonly armor?: number;
  readonly rangedSkill?: number;
  readonly meleeSkill?: number;
  readonly weapon?: BoardingWeaponProfile;
  readonly meleeWeapon?: BoardingMeleeProfile;
}

export interface BoardingSuppressionZone {
  readonly ownerId: string;
  readonly team: BoardingTeam;
  readonly center: BoardingHex;
}

export interface BoardingCombatLogEntry {
  readonly round: number;
  readonly text: string;
}

export interface EmergencyLoot extends BoardingHex {
  readonly id: string;
  readonly type: ShipComponentType;
  readonly componentId: string;
  readonly name: string;
  readonly cargoTons: number;
  readonly holderId?: string;
  readonly secured?: boolean;
}

export interface EmergencyBoardingMission {
  readonly roundLimit: number;
  readonly cargoFree: number;
  readonly loot: readonly EmergencyLoot[];
}

export interface EmergencyBoardingSnapshot {
  readonly cargoFree: number;
  readonly collapseVictims: readonly string[];
  readonly roundLimit: number;
  readonly loot: readonly EmergencyLoot[];
}

export interface BoardingEncounterSnapshot {
  readonly seed: number;
  readonly map: BoardingMapDefinition;
  readonly round: number;
  readonly activeTeam: BoardingTeam;
  readonly selectedUnitId: string | null;
  readonly outcome: BoardingOutcome;
  readonly units: readonly BoardingUnit[];
  readonly doorStates: Readonly<Record<string, boolean>>;
  readonly log: readonly BoardingCombatLogEntry[];
  readonly suppressionZones: readonly BoardingSuppressionZone[];
  readonly allowRetreat: boolean;
  readonly randomCalls: number;
  readonly emergency?: EmergencyBoardingSnapshot;
}

export interface BoardingAttackResult {
  readonly attackerId: string;
  readonly targetId: string;
  readonly hit: boolean;
  readonly chancePercent: number;
  readonly damage: number;
  readonly targetHp: number;
  readonly targetDefeated: boolean;
}

/** Visual-only events; never persisted and never used to resolve tactical rules. */
export type BoardingPresentationEvent =
  | {
      readonly kind: 'move';
      readonly unitId: string;
      readonly from: BoardingHex;
      readonly to: BoardingHex;
    }
  | {
      readonly kind: 'attack';
      readonly unitId: string;
      readonly aim: BoardingHex;
      readonly melee: boolean;
      readonly results: readonly BoardingAttackResult[];
    }
  | { readonly kind: 'door'; readonly doorId: string };

export interface BoardingTacticalService {
  setPresentationSink(sink: ((event: BoardingPresentationEvent) => void) | null): void;
  getSnapshot(): BoardingEncounterSnapshot;
  selectUnit(unitId: string | null): BoardingEncounterSnapshot;
  reachable(unitId: string, maximumAp?: number): Readonly<Record<string, number>>;
  move(unitId: string, target: BoardingHex): boolean;
  openDoor(unitId: string, doorId: string): boolean;
  shoot(attackerId: string, targetId: string): BoardingAttackResult | null;
  melee(attackerId: string, targetId: string): BoardingAttackResult | null;
  fireCone(attackerId: string, aim: BoardingHex): readonly BoardingAttackResult[] | null;
  suppress(attackerId: string, targetId: string): BoardingAttackResult | null;
  suppressArea(unitId: string, center: BoardingHex): boolean;
  overwatch(unitId: string, target: BoardingHex): boolean;
  holdCover(unitId: string): boolean;
  endTurn(): BoardingEncounterSnapshot;
  retreat(unitId?: string): BoardingEncounterSnapshot;
  recoverLoot(unitId: string, lootId: string): boolean;
  unloadLoot(unitId: string): boolean;
}

export interface CreateBoardingEncounterOptions {
  readonly seed: number;
  readonly mapId?: string;
  readonly playerUnits: readonly BoardingUnitTemplate[];
  readonly enemyUnits: readonly BoardingUnitTemplate[];
  readonly allowRetreat?: boolean;
  readonly restore?: BoardingEncounterSnapshot;
  readonly emergency?: EmergencyBoardingMission;
}
