import type { ShipMineDefinition } from '../../core/combat-types';
import { COMPONENT_TIER_LABELS } from './ship-upgrade-rules';
import { SHIP_MINE_CATALOG } from '../combat/ship-mines';

import type {
  ShipComponentType,
  ShipArmorProtection,
  ShipWeaponFamily,
  ShipWeaponProfile,
  ShipWeaponRole,
  ShipWeaponMountKind,
} from '../../core/ship-types';

export type { ShipComponentType } from '../../core/ship-types';

export interface ShipComponentDefinition {
  readonly id: string;
  readonly type: ShipComponentType;
  readonly name: string;
  readonly tier: number;
  readonly power: number;
  readonly cost: number;
  readonly output?: number;
  readonly speed?: number;
  readonly bonus?: number;
  readonly armor?: ShipArmorProtection;
  readonly range?: number;
  readonly yield?: number;
  readonly chance?: number;
  readonly weapon?: ShipWeaponProfile;
  readonly mine?: ShipMineDefinition;
  readonly baseId?: string;
  readonly specialSalvage?: boolean;
  readonly shipyardVariant?: boolean;
  readonly salvageModifier?: 'efficiency' | 'damage' | 'performance';
  readonly salvageModifierPct?: number;
}

type ComponentSeed = readonly [
  id: string,
  name: string,
  tier: number,
  power: number,
  cost: number,
  effect?: number,
  chance?: number,
];

interface WeaponFamilySeed {
  readonly id: string;
  readonly family: ShipWeaponFamily;
  readonly name: string;
  readonly role: ShipWeaponRole;
  readonly shieldDamage: number;
  readonly hullDamage: number;
  readonly nativeShieldDamage: readonly number[];
  readonly nativeHullDamage: readonly number[];
  readonly rangeMeters: number;
  readonly cooldownSeconds: number;
  readonly heat: number;
  readonly ammoPerShot: number;
  readonly mount: ShipWeaponMountKind;
  readonly arcDegrees: number;
  readonly powerMultiplier: number;
  readonly costMultiplier: number;
  readonly legacyIds?: boolean;
}

const ROMAN_TIERS = COMPONENT_TIER_LABELS;
const WEAPON_DAMAGE_SCALE = [1, 1.3, 1.65, 2.05, 2.5, 3, 3.6, 4.3, 5.1] as const;
const WEAPON_RANGE_SCALE = [1, 1.06, 1.12, 1.18, 1.24, 1.3, 1.36, 1.42, 1.48] as const;
const WEAPON_COOLDOWN_SCALE = [1, 0.97, 0.94, 0.91, 0.88, 0.85, 0.82, 0.79, 0.76] as const;
const WEAPON_POWER = [6, 10, 16, 22, 26, 38, 46, 55, 66] as const;
const WEAPON_COST = [
  0, 850000, 1800000, 2600000, 4700000, 8200000, 12000000, 18000000, 27000000,
] as const;

const WEAPON_FAMILIES: readonly WeaponFamilySeed[] = [
  {
    id: 'pulse-laser',
    family: 'pulse_laser',
    name: 'Pulse Laser Mount',
    role: 'balanced',
    shieldDamage: 56,
    hullDamage: 56,
    nativeShieldDamage: [15, 19.5, 24.75, 30.75, 37.5, 45],
    nativeHullDamage: [15, 19.5, 24.75, 30.75, 37.5, 45],
    rangeMeters: 750,
    cooldownSeconds: 3,
    heat: 6,
    ammoPerShot: 0,
    mount: 'turret',
    arcDegrees: 360,
    powerMultiplier: 1,
    costMultiplier: 1,
    legacyIds: true,
  },
  {
    id: 'front-repeater',
    family: 'front_repeater',
    name: 'Front Repeater',
    role: 'balanced',
    shieldDamage: 6,
    hullDamage: 6,
    nativeShieldDamage: [1.75, 2.28, 2.89, 3.59, 4.38, 5.25],
    nativeHullDamage: [1.75, 2.28, 2.89, 3.59, 4.38, 5.25],
    rangeMeters: 600,
    cooldownSeconds: 0.2,
    heat: 3,
    ammoPerShot: 0,
    mount: 'forward',
    arcDegrees: 60,
    powerMultiplier: 0.85,
    costMultiplier: 1,
  },
  {
    id: 'flux-projector',
    family: 'flux_projector',
    name: 'Flux Projector',
    role: 'shield',
    shieldDamage: 45,
    hullDamage: 3,
    nativeShieldDamage: [15, 19.5, 24.75, 30.75, 37.5, 45],
    nativeHullDamage: [1, 1.3, 1.65, 2.05, 2.5, 3, 3.6, 4.3, 5.1],
    rangeMeters: 700,
    cooldownSeconds: 1,
    heat: 9,
    ammoPerShot: 0,
    mount: 'forward',
    arcDegrees: 60,
    powerMultiplier: 1.1,
    costMultiplier: 1.2,
  },
  {
    id: 'plasma-battery',
    family: 'plasma_battery',
    name: 'Plasma Battery',
    role: 'balanced',
    shieldDamage: 24,
    hullDamage: 24,
    nativeShieldDamage: [12, 15.6, 19.8, 24.6, 30, 36],
    nativeHullDamage: [12, 15.6, 19.8, 24.6, 30, 36],
    rangeMeters: 350,
    cooldownSeconds: 1.2,
    heat: 12,
    ammoPerShot: 0,
    mount: 'broadside',
    arcDegrees: 90,
    powerMultiplier: 1.35,
    costMultiplier: 1.3,
  },
  {
    id: 'guided-missile',
    family: 'guided_missile',
    name: 'Guided Missile Battery',
    role: 'balanced',
    shieldDamage: 54,
    hullDamage: 75,
    nativeShieldDamage: [15, 19.5, 24.75, 30.75, 37.5, 45],
    nativeHullDamage: [24, 31.2, 39.6, 49.2, 60, 72],
    rangeMeters: 1300,
    cooldownSeconds: 5,
    heat: 2,
    ammoPerShot: 1,
    mount: 'guided',
    arcDegrees: 360,
    powerMultiplier: 0.7,
    costMultiplier: 1.15,
  },
  {
    id: 'ion-laser',
    family: 'ion_laser',
    name: 'Ion Laser Array',
    role: 'shield',
    shieldDamage: 113,
    hullDamage: 6,
    nativeShieldDamage: [30, 39, 49.5, 61.5, 75, 90],
    nativeHullDamage: [1, 1.3, 1.65, 2.05, 2.5, 3, 3.6, 4.3, 5.1],
    rangeMeters: 700,
    cooldownSeconds: 5,
    heat: 8,
    ammoPerShot: 0,
    mount: 'turret',
    arcDegrees: 360,
    powerMultiplier: 1.15,
    costMultiplier: 1.15,
  },
  {
    id: 'ion-cannon',
    family: 'ion_cannon',
    name: 'Ion Cannon',
    role: 'shield',
    shieldDamage: 50,
    hullDamage: 3,
    nativeShieldDamage: [16, 20.8, 26.4, 32.8, 40, 48],
    nativeHullDamage: [1, 1.3, 1.65, 2.05, 2.5, 3, 3.6, 4.3, 5.1],
    rangeMeters: 650,
    cooldownSeconds: 1.5,
    heat: 14,
    ammoPerShot: 0,
    mount: 'broadside',
    arcDegrees: 90,
    powerMultiplier: 1.45,
    costMultiplier: 1.35,
  },
  {
    id: 'autocannon',
    family: 'autocannon',
    name: 'Autocannon Battery',
    role: 'hull',
    shieldDamage: 8,
    hullDamage: 34,
    nativeShieldDamage: [2, 2.6, 3.3, 4.1, 5, 6],
    nativeHullDamage: [8, 10.4, 13.2, 16.4, 20, 24],
    rangeMeters: 900,
    cooldownSeconds: 0.8,
    heat: 4,
    ammoPerShot: 1,
    mount: 'broadside',
    arcDegrees: 90,
    powerMultiplier: 0.8,
    costMultiplier: 1,
  },
  {
    id: 'railgun',
    family: 'railgun',
    name: 'Railgun',
    role: 'hull',
    shieldDamage: 5,
    hullDamage: 300,
    nativeShieldDamage: [0.9, 1.26, 1.44, 1.8, 2.34, 2.7],
    nativeHullDamage: [54, 70.2, 89.1, 110.7, 135, 162],
    rangeMeters: 1600,
    cooldownSeconds: 7.2,
    heat: 10,
    ammoPerShot: 1,
    mount: 'forward',
    arcDegrees: 60,
    powerMultiplier: 1.2,
    costMultiplier: 1.3,
  },
  {
    id: 'he-missile',
    family: 'he_missile',
    name: 'HE Missile Battery',
    role: 'hull',
    shieldDamage: 10,
    hullDamage: 93,
    nativeShieldDamage: [2, 2.6, 3.3, 4.1, 5, 6],
    nativeHullDamage: [35, 45.5, 57.75, 71.75, 87.5, 105],
    rangeMeters: 1100,
    cooldownSeconds: 6,
    heat: 2,
    ammoPerShot: 1,
    mount: 'guided',
    arcDegrees: 360,
    powerMultiplier: 0.75,
    costMultiplier: 1.25,
  },
];

function definitions(
  type: ShipComponentType,
  seeds: readonly ComponentSeed[],
  effectKey?: 'output' | 'speed' | 'bonus' | 'range' | 'yield'
): readonly ShipComponentDefinition[] {
  return seeds.map(([id, name, tier, power, cost, effect, chance]) => ({
    id,
    type,
    name,
    tier,
    power,
    cost,
    ...(effectKey && effect !== undefined ? { [effectKey]: effect } : {}),
    ...(chance !== undefined ? { chance } : {}),
  }));
}

function scaled(value: number, multiplier: number): number {
  return Math.max(1, Math.round(value * multiplier));
}

function extendedDamage(values: readonly number[], index: number): number {
  return (
    values[index] ??
    Number((((values[5] ?? 0) * WEAPON_DAMAGE_SCALE[index]!) / WEAPON_DAMAGE_SCALE[5]).toFixed(2))
  );
}

function weaponDefinitions(seed: WeaponFamilySeed): readonly ShipComponentDefinition[] {
  return ROMAN_TIERS.map((roman, index) => {
    const tier = index + 1;
    const damageScale = WEAPON_DAMAGE_SCALE[index] ?? 1;
    const rangeScale = WEAPON_RANGE_SCALE[index] ?? 1;
    const cooldownScale = WEAPON_COOLDOWN_SCALE[index] ?? 1;
    const basePower = WEAPON_POWER[index] ?? WEAPON_POWER[0];
    const baseCost = WEAPON_COST[index] ?? WEAPON_COST[0];

    return {
      id: seed.legacyIds ? `weapon${tier}` : `weapon-${seed.id}-${tier}`,
      type: 'weapon',
      name: `${seed.name} Mk ${roman}`,
      tier,
      // A starter pulse laser must fit the standard Mk I reactor budget
      // alongside the miner's tractor, sensors, shield and drill module.
      power: seed.id === 'pulse-laser' && tier === 1 ? 5 : scaled(basePower, seed.powerMultiplier),
      cost: Math.round(baseCost * seed.costMultiplier),
      weapon: {
        family: seed.family,
        role: seed.role,
        shieldDamage: scaled(seed.shieldDamage, damageScale),
        hullDamage: scaled(seed.hullDamage, damageScale),
        combatShieldDamage: extendedDamage(seed.nativeShieldDamage, index),
        combatHullDamage: extendedDamage(seed.nativeHullDamage, index),
        rangeMeters: scaled(seed.rangeMeters, rangeScale),
        cooldownSeconds: Number((seed.cooldownSeconds * cooldownScale).toFixed(2)),
        heat: scaled(seed.heat, damageScale),
        ammoPerShot: seed.ammoPerShot,
        mount: seed.mount,
        arcDegrees: seed.arcDegrees,
      },
    };
  });
}

/** Four placement options per tier, each with the same total armor allocation. */
const ARMOR_STRENGTH_PCT = [15, 22, 29, 36, 43, 50, 57, 64, 71] as const;
const ARMOR_FACINGS = [
  { id: 'rear', label: 'Heck' },
  { id: 'front', label: 'Bug' },
  { id: 'sides', label: 'Backbord / Steuerbord' },
  { id: 'all', label: 'Rundum' },
] as const;

function armorDefinitions(): readonly ShipComponentDefinition[] {
  return ARMOR_STRENGTH_PCT.flatMap((percent, index) =>
    ARMOR_FACINGS.map(({ id, label }) => {
      const full = percent / 100;
      const sides = full / 2;
      const all = full / 4;
      return {
        id: `armor-${id}-${index + 1}`,
        type: 'armor' as const,
        name: `Hüllenpanzerung ${label} Mk ${ROMAN_TIERS[index]}`,
        tier: index + 1,
        power: 0,
        cost: index === 0 ? 120000 : Math.round(120000 * (index + 1) ** 2.1),
        armor: {
          front: id === 'front' ? full : id === 'all' ? all : 0,
          rear: id === 'rear' ? full : id === 'all' ? all : 0,
          port: id === 'sides' ? sides : id === 'all' ? all : 0,
          starboard: id === 'sides' ? sides : id === 'all' ? all : 0,
        },
      };
    })
  );
}

export const SHIP_COMPONENT_CATALOG: Readonly<
  Partial<Record<ShipComponentType, readonly ShipComponentDefinition[]>>
> = {
  reactor: definitions(
    'reactor',
    [
      ['reactor1', 'Plasma Reactor Mk I', 1, 0, 0, 40],
      ['reactor2', 'Plasma Reactor Mk II', 2, 0, 900000, 55],
      ['reactor3', 'Plasma Reactor Mk III', 3, 0, 1800000, 72],
      ['reactor4', 'Plasma Reactor Mk IV', 4, 0, 3000000, 128],
      ['reactor5', 'Plasma Reactor Mk V', 5, 0, 5000000, 160],
      ['reactor6', 'Plasma Reactor Mk VI', 6, 0, 8000000, 198],
      ['reactor7', 'Plasma Reactor Mk VII', 7, 0, 12000000, 250],
      ['reactor8', 'Plasma Reactor Mk VIII', 8, 0, 18000000, 307],
      ['reactor9', 'Plasma Reactor Mk IX', 9, 0, 27000000, 375],
    ],
    'output'
  ),
  engine: definitions(
    'engine',
    [
      ['engine1', 'Plasma Drive Mk I', 1, 9, 0, 0],
      ['engine2', 'Plasma Drive Mk II', 2, 13, 700000, 0.12],
      ['engine3', 'Plasma Drive Mk III', 3, 17, 1450000, 0.25],
      ['engine4', 'Plasma Drive Mk IV', 4, 22, 2300000, 0.4],
      ['engine5', 'Plasma Drive Mk V', 5, 28, 4000000, 0.58],
      ['engine6', 'Plasma Drive Mk VI', 6, 35, 6500000, 0.78],
      ['engine7', 'Plasma Drive Mk VII', 7, 42, 9500000, 1.02],
      ['engine8', 'Plasma Drive Mk VIII', 8, 51, 14500000, 1.3],
      ['engine9', 'Plasma Drive Mk IX', 9, 61, 21500000, 1.62],
    ],
    'speed'
  ),
  shield: definitions(
    'shield',
    [
      ['shield1', 'Deflector Grid Mk I', 1, 8, 0, 0],
      ['shield2', 'Deflector Grid Mk II', 2, 12, 800000, 18],
      ['shield3', 'Deflector Grid Mk III', 3, 16, 1650000, 36],
      ['shield4', 'Deflector Grid Mk IV', 4, 21, 2500000, 56],
      ['shield5', 'Deflector Grid Mk V', 5, 26, 4400000, 80],
      ['shield6', 'Deflector Grid Mk VI', 6, 32, 7200000, 108],
      ['shield7', 'Deflector Grid Mk VII', 7, 39, 10500000, 142],
      ['shield8', 'Deflector Grid Mk VIII', 8, 47, 15700000, 182],
      ['shield9', 'Deflector Grid Mk IX', 9, 56, 23500000, 230],
    ],
    'bonus'
  ),
  armor: armorDefinitions(),
  hull: definitions(
    'hull',
    [
      ['hull1', 'Reinforced Hull Mk I', 1, 0, 0, 0],
      ['hull2', 'Reinforced Hull Mk II', 2, 0, 650000, 16],
      ['hull3', 'Reinforced Hull Mk III', 3, 0, 1350000, 32],
      ['hull4', 'Reinforced Hull Mk IV', 4, 0, 2000000, 50],
      ['hull5', 'Reinforced Hull Mk V', 5, 0, 3500000, 72],
      ['hull6', 'Reinforced Hull Mk VI', 6, 0, 5800000, 98],
      ['hull7', 'Reinforced Hull Mk VII', 7, 0, 8500000, 130],
      ['hull8', 'Reinforced Hull Mk VIII', 8, 0, 12800000, 168],
      ['hull9', 'Reinforced Hull Mk IX', 9, 0, 19200000, 212],
    ],
    'bonus'
  ),
  sensor: definitions(
    'sensor',
    [
      ['sensor1', 'Sensor Array Mk I', 1, 4, 0, 0],
      ['sensor2', 'Sensor Array Mk II', 2, 6, 550000, 0.15],
      ['sensor3', 'Sensor Array Mk III', 3, 8, 1150000, 0.3],
      ['sensor4', 'Sensor Array Mk IV', 4, 10, 1800000, 0.45],
      ['sensor5', 'Sensor Array Mk V', 5, 13, 3200000, 0.62],
      ['sensor6', 'Sensor Array Mk VI', 6, 16, 5400000, 0.82],
      ['sensor7', 'Sensor Array Mk VII', 7, 19, 7900000, 1.05],
      ['sensor8', 'Sensor Array Mk VIII', 8, 23, 11800000, 1.3],
      ['sensor9', 'Sensor Array Mk IX', 9, 28, 17700000, 1.58],
    ],
    'range'
  ),
  weapon: WEAPON_FAMILIES.flatMap(weaponDefinitions),
  mine: SHIP_MINE_CATALOG.map((mine) => ({
    id: mine.id,
    type: 'mine' as const,
    name: mine.name,
    tier: mine.tier,
    power: 0,
    cost: mine.cost,
    mine,
  })),
  cargo: definitions(
    'cargo',
    [
      ['cargo1', 'Cargo Module Mk I', 1, 0, 0, 30],
      ['cargo2', 'Cargo Module Mk II', 2, 0, 600000, 45],
      ['cargo3', 'Cargo Module Mk III', 3, 0, 1250000, 65],
      ['cargo4', 'Cargo Module Mk IV', 4, 0, 1900000, 90],
      ['cargo5', 'Cargo Module Mk V', 5, 0, 3300000, 120],
      ['cargo6', 'Cargo Module Mk VI', 6, 0, 5200000, 155],
      ['cargo7', 'Cargo Module Mk VII', 7, 0, 7600000, 198],
      ['cargo8', 'Cargo Module Mk VIII', 8, 0, 11400000, 249],
      ['cargo9', 'Cargo Module Mk IX', 9, 0, 17100000, 310],
    ],
    'bonus'
  ),
  mining: definitions(
    'mining',
    [
      ['mining1', 'Mining Laser Mk I', 1, 9, 0, 0],
      ['mining2', 'Mining Laser Mk II', 2, 13, 750000, 0.15],
      ['mining3', 'Mining Laser Mk III', 3, 17, 1550000, 0.3],
      ['mining4', 'Mining Laser Mk IV', 4, 22, 2400000, 0.48],
      ['mining5', 'Mining Laser Mk V', 5, 28, 4200000, 0.68],
      ['mining6', 'Mining Laser Mk VI', 6, 35, 6800000, 0.92],
      ['mining7', 'Mining Laser Mk VII', 7, 42, 10000000, 1.2],
      ['mining8', 'Mining Laser Mk VIII', 8, 51, 15000000, 1.55],
      ['mining9', 'Mining Laser Mk IX', 9, 61, 22500000, 1.95],
    ],
    'yield'
  ),
  tractor: definitions(
    'tractor',
    [
      ['tractor1', 'Tractor Beam Mk I', 1, 5, 0, 340],
      ['tractor2', 'Tractor Beam Mk II', 2, 7, 650000, 420],
      ['tractor3', 'Tractor Beam Mk III', 3, 10, 1350000, 510],
      ['tractor4', 'Tractor Beam Mk IV', 4, 13, 2300000, 610],
      ['tractor5', 'Tractor Beam Mk V', 5, 17, 4000000, 720],
      ['tractor6', 'Tractor Beam Mk VI', 6, 22, 6800000, 840],
      ['tractor7', 'Tractor Beam Mk VII', 7, 27, 10000000, 980],
      ['tractor8', 'Tractor Beam Mk VIII', 8, 33, 15000000, 1140],
      ['tractor9', 'Tractor Beam Mk IX', 9, 40, 22500000, 1320],
    ],
    'range'
  ),
  salvage: definitions(
    'salvage',
    [
      ['salvage1', 'Salvage Module Mk I', 1, 7, 0, 0, 0],
      ['salvage2', 'Salvage Module Mk II', 2, 11, 750000, 0.15, 5],
      ['salvage3', 'Salvage Module Mk III', 3, 15, 1550000, 0.3, 10],
      ['salvage4', 'Salvage Module Mk IV', 4, 20, 2400000, 0.48, 15],
      ['salvage5', 'Salvage Module Mk V', 5, 26, 4200000, 0.68, 22],
      ['salvage6', 'Salvage Module Mk VI', 6, 33, 6800000, 0.92, 30],
      ['salvage7', 'Salvage Module Mk VII', 7, 40, 10000000, 1.2, 38],
      ['salvage8', 'Salvage Module Mk VIII', 8, 48, 15000000, 1.55, 46],
      ['salvage9', 'Salvage Module Mk IX', 9, 58, 22500000, 1.95, 54],
    ],
    'yield'
  ),
};
