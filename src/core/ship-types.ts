import type { ShipInsignia } from './ship-insignia';
export type ShipUpgradeStage = 1 | 2 | 3;

export type ShipRole = 'mining' | 'freighter' | 'salvage' | 'patrol' | 'allrounder';

/** The starter can perform civilian field work without inheriting specialist career perks. */
export function shipRoleSupports(
  role: ShipRole,
  activity: 'mining' | 'salvage' | 'freighter'
): boolean {
  return role === activity || role === 'allrounder';
}

export type ShipComponentType =
  | 'reactor'
  | 'engine'
  | 'shield'
  | 'hull'
  | 'armor'
  | 'sensor'
  | 'weapon'
  | 'mine'
  | 'cargo'
  | 'mining'
  | 'salvage'
  | 'tractor';

/** Directional hull damage mitigation, from 0 to 1. */
export interface ShipArmorProtection {
  readonly front: number;
  readonly rear: number;
  readonly port: number;
  readonly starboard: number;
}

export type ShipWeaponRole = 'balanced' | 'shield' | 'hull';
export type ShipWeaponMountKind = 'turret' | 'broadside' | 'forward' | 'guided';
export type ShipWeaponFacing = 'port' | 'starboard' | 'forward';

export type ShipWeaponFamily =
  | 'pulse_laser'
  | 'front_repeater'
  | 'flux_projector'
  | 'plasma_battery'
  | 'guided_missile'
  | 'ion_laser'
  | 'ion_cannon'
  | 'autocannon'
  | 'railgun'
  | 'he_missile';

export interface ShipWeaponProfile {
  readonly family: ShipWeaponFamily;
  readonly role: ShipWeaponRole;
  readonly shieldDamage: number;
  readonly hullDamage: number;
  readonly combatShieldDamage?: number;
  readonly combatHullDamage?: number;
  readonly rangeMeters: number;
  readonly cooldownSeconds: number;
  readonly heat: number;
  readonly ammoPerShot: number;
  readonly mount?: ShipWeaponMountKind;
  readonly arcDegrees?: number;
}

export interface LooseShipComponent {
  readonly uid: string;
  readonly type: ShipComponentType;
  readonly componentId: string;
  readonly name: string;
  readonly tier: number;
  readonly cargoTons: number;
  readonly sourceWreckId: string;
  readonly source?: 'salvage' | 'removed' | 'purchased' | 'campaign';
}

export type ShipStationSkill =
  'piloting' | 'sensors' | 'weapons' | 'engineering' | 'mining' | 'salvage' | 'logistics';

export interface ShipStationDefinition {
  readonly id: string;
  readonly skill: ShipStationSkill;
}

export type ShipSpecialCargoKind = 'mining' | 'salvage';

export interface ShipSpecialCargoProfile {
  readonly kind: ShipSpecialCargoKind;
}

export interface ShipGameplayProfile {
  /** Role-defined local/combat cruise speed before engine upgrades. */
  readonly combatBaseSpeed?: number;
  readonly combatTurnRate?: number;
  readonly combatAcceleration?: number;
  readonly hullPoints: number;
  readonly shieldModifier: number;
  readonly fuelCapacity: number;
  readonly fuelUse: number;
  readonly weaponSlots: number;
  readonly crewBerths: number;
  readonly maxComponentTier: number;
  readonly stations: readonly ShipStationDefinition[];
  readonly specialCargo: ShipSpecialCargoProfile | null;
}

export interface ShipGameplayOverrides {
  readonly combatBaseSpeed?: number;
  readonly hullPoints?: number;
  readonly shieldModifier?: number;
  readonly fuelCapacity?: number;
  readonly fuelUse?: number;
  readonly weaponSlots?: number;
  readonly crewBerths?: number;
  readonly maxComponentTier?: number;
  readonly specialCargo?: ShipSpecialCargoProfile | null;
}

export interface ResolvedShipGameplayStats extends ShipGameplayProfile {
  readonly cargoCapacityTons: number;
  readonly cruiseSpeed: number;
}

export type ShipEffectLayer = 'below' | 'above';

export interface ShipHardpoint {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly layer?: ShipEffectLayer;
}

export interface ShipWeaponHardpoint extends ShipHardpoint {
  readonly slotIndex: number;
  readonly facing: ShipWeaponFacing;
  /** Authoritative fitting policy for this mount. Legacy JSON without this field accepts all types. */
  readonly allowedMounts?: readonly ShipWeaponMountKind[];
  /** Optional whitelist of catalog weapon families. */
  readonly allowedFamilies?: readonly ShipWeaponFamily[];
  /** Maximum firing arc in degrees, additionally limited by the installed weapon's own arc. */
  readonly arcDegrees?: number;
}

export interface ShipPivot {
  readonly x: number;
  readonly y: number;
}

export interface ShipManeuverThruster extends ShipHardpoint {
  readonly forceX: number;
  readonly forceY: number;
}

export interface ShipHullGeometry {
  readonly centerX: number;
  readonly centerY: number;
  readonly radiusX: number;
  readonly radiusY: number;
}

export interface ShipShieldGeometry extends ShipHullGeometry {
  readonly maxHp: number;
  readonly modifier: number;
}

/** Direction and cone are degrees, range is a multiple of sprite width. */
export interface ShipLightHardpoint extends ShipHardpoint {
  readonly angleDegrees: number;
  readonly arcDegrees: number;
  readonly range: number;
  readonly intensity: number;
  readonly color: string;
  readonly softness: number;
  readonly spill: number;
}

export interface ShipHardpoints {
  readonly sourceWidth: number;
  readonly sourceHeight: number;
  /** Visible hull width excluding transparent padding. */
  readonly visibleWidthPx?: number;
  readonly hull?: ShipHullGeometry;
  readonly pivot: ShipPivot;
  readonly engines: readonly ShipHardpoint[];
  readonly headlights?: readonly ShipLightHardpoint[];
  readonly weaponLasers?: readonly ShipHardpoint[];
  readonly weaponMounts?: readonly ShipWeaponHardpoint[];
  readonly miningLasers: readonly ShipHardpoint[];
  readonly tractorBeams?: readonly ShipHardpoint[];
  readonly collectionPoints?: readonly ShipHardpoint[];
  readonly grapplingHooks?: readonly ShipHardpoint[];
  readonly maneuverThrusters: readonly ShipManeuverThruster[];
  readonly shield: ShipShieldGeometry;
}

export interface ShipSprite {
  readonly assetUrl: string;
  readonly widthPx: number;
  readonly heightPx: number;
  readonly facing: 'right';
  readonly hardpoints: ShipHardpoints;
}

export interface ShipNavigationStats {
  readonly cruiseSpeed: number;
}

export interface ShipDefinition {
  /** Derived player presentation metadata; not a hull-catalog or equipment property. */
  readonly insignia?: ShipInsignia;
  readonly upgradeStage?: ShipUpgradeStage;
  readonly designId?: string;
  readonly id: string;
  readonly name: string;
  readonly role: ShipRole;
  readonly nominalLengthMeters: number;
  readonly cargoCapacityTons: number;
  readonly sprite: ShipSprite;
  readonly navigation: ShipNavigationStats;
  readonly gameplayOverrides?: ShipGameplayOverrides;
}
