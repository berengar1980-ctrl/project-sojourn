import type { ShipMineDefinition, ShipMineKind } from '../../core/combat-types';

interface MineSeed {
  readonly kind: ShipMineKind;
  readonly name: string;
  readonly shieldDamage: readonly number[];
  readonly hullDamage: readonly number[];
  readonly stealth: number;
  readonly triggerRadiusMeters: number;
  readonly blastRadiusMeters: number;
  readonly pursuitSeconds: number;
  readonly pursuitSpeedMetersPerSecond: number;
  readonly cost: number;
}

import { COMPONENT_TIER_LABELS } from '../ships/ship-upgrade-rules';

const ROMAN_TIERS = COMPONENT_TIER_LABELS;
const RANGE_SCALE = [1, 1.05, 1.1, 1.15, 1.2, 1.25, 1.3, 1.35, 1.4] as const;
const COST_SCALE = [1, 1.7, 2.8, 4.3, 6.4, 9.2, 13.5, 20, 30] as const;

const MINE_SEEDS: readonly MineSeed[] = [
  {
    kind: 'ion',
    name: 'Ion Mine',
    shieldDamage: [11.7, 15.3, 19.26, 23.94, 29.34, 35.1],
    hullDamage: [0.9, 1.26, 1.44, 1.8, 2.34, 2.7],
    stealth: 42,
    triggerRadiusMeters: 90,
    blastRadiusMeters: 65,
    pursuitSeconds: 2.5,
    pursuitSpeedMetersPerSecond: 100,
    cost: 120000,
  },
  {
    kind: 'shaped_charge',
    name: 'Shaped-Charge Mine',
    shieldDamage: [1.8, 2.34, 3.06, 3.78, 4.5, 5.4],
    hullDamage: [13.5, 17.64, 22.32, 27.72, 33.84, 40.5],
    stealth: 55,
    triggerRadiusMeters: 70,
    blastRadiusMeters: 45,
    pursuitSeconds: 2,
    pursuitSpeedMetersPerSecond: 115,
    cost: 150000,
  },
  {
    kind: 'hunter',
    name: 'Hunter Mine',
    shieldDamage: [7.2, 9.36, 11.88, 14.76, 18, 21.6],
    hullDamage: [7.2, 9.36, 11.88, 14.76, 18, 21.6],
    stealth: 70,
    triggerRadiusMeters: 110,
    blastRadiusMeters: 55,
    pursuitSeconds: 4,
    pursuitSpeedMetersPerSecond: 130,
    cost: 220000,
  },
];

function scaled(value: number, multiplier: number): number {
  return Math.max(1, Math.round(value * multiplier));
}

function damageAt(values: readonly number[], index: number): number {
  return (
    values[index] ??
    Number((Math.round((values[0]! / 0.18) * [3.6, 4.3, 5.1][index - 6]!) * 0.18).toFixed(2))
  );
}

function definitions(seed: MineSeed): readonly ShipMineDefinition[] {
  return ROMAN_TIERS.map((roman, index) => {
    const tier = index + 1;
    const rangeScale = RANGE_SCALE[index] ?? 1;
    const costScale = COST_SCALE[index] ?? 1;

    return {
      id: `mine-${seed.kind.replace('_', '-')}-${tier}`,
      kind: seed.kind,
      name: `${seed.name} Mk ${roman}`,
      tier,
      cost: Math.round(seed.cost * costScale),
      shieldDamage: damageAt(seed.shieldDamage, index),
      hullDamage: damageAt(seed.hullDamage, index),
      stealth: seed.stealth + index * 2,
      triggerRadiusMeters: scaled(seed.triggerRadiusMeters, rangeScale),
      blastRadiusMeters: scaled(seed.blastRadiusMeters, rangeScale),
      pursuitSeconds:
        seed.pursuitSeconds === 0 ? 0 : Number((seed.pursuitSeconds + index * 0.35).toFixed(2)),
      pursuitSpeedMetersPerSecond:
        seed.pursuitSpeedMetersPerSecond === 0
          ? 0
          : scaled(seed.pursuitSpeedMetersPerSecond, rangeScale),
    };
  });
}

export const SHIP_MINE_CATALOG: readonly ShipMineDefinition[] = MINE_SEEDS.flatMap(definitions);

export function getShipMine(id: string): ShipMineDefinition | null {
  return SHIP_MINE_CATALOG.find((mine) => mine.id === id) ?? null;
}

export function getShipMinesByKind(kind: ShipMineKind): readonly ShipMineDefinition[] {
  return SHIP_MINE_CATALOG.filter((mine) => mine.kind === kind);
}
