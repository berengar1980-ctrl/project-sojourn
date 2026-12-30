import {
  shipRoleSupports,
  type ShipComponentType,
  type ShipDefinition,
  type ShipUpgradeStage,
} from '../../core/ship-types';

export const SHIP_UPGRADE_STAGES = [1, 2, 3] as const;
export const MAX_COMPONENT_TIER = 9;
export const COMPONENT_TIER_LABELS = [
  'I',
  'II',
  'III',
  'IV',
  'V',
  'VI',
  'VII',
  'VIII',
  'IX',
] as const;

// Provisional values; validate with seeded 2-vs-1 combat and economy simulations.
export const SHIP_UPGRADE_RULES = {
  1: { maxTier: 3, mineSlots: 1, hull: 1, shield: 1, cargo: 1, fuel: 1, cost: 0 },
  2: { maxTier: 6, mineSlots: 2, hull: 1.2, shield: 1.2, cargo: 1.5, fuel: 1.3, cost: 4 },
  3: { maxTier: 9, mineSlots: 3, hull: 1.4, shield: 1.4, cargo: 2.25, fuel: 1.69, cost: 12 },
} as const;

export function isShipUpgradeStage(value: unknown): value is ShipUpgradeStage {
  return value === 1 || value === 2 || value === 3;
}

export function shipUpgradeStage(ship: ShipDefinition): ShipUpgradeStage {
  return ship.role === 'allrounder' ? 1 : (ship.upgradeStage ?? 1);
}

export function shipWithUpgradeStage(
  ship: ShipDefinition,
  stage: ShipUpgradeStage
): ShipDefinition {
  return { ...ship, upgradeStage: ship.role === 'allrounder' ? 1 : stage };
}

/** Special legacy pirate/drone hulls retain their explicit caps independently of ordinary upgrades. */
export function shipModuleTierLimit(ship: ShipDefinition, type?: ShipComponentType): number {
  if (ship.role === 'allrounder')
    return type === 'armor' || type === 'hull' || type === 'mine' || type === 'weapon' ? 0 : 1;
  const stage = shipUpgradeStage(ship);
  if (ship.upgradeStage === undefined && ship.gameplayOverrides?.maxComponentTier !== undefined)
    return type === 'armor' ? 6 : ship.gameplayOverrides.maxComponentTier;
  if (type === 'armor' && stage < 3) return 0;
  if (type === 'hull' && stage < 2) return 0;
  if (type === 'mining' && !shipRoleSupports(ship.role, 'mining')) return 0;
  if (type === 'salvage' && !shipRoleSupports(ship.role, 'salvage')) return 0;
  return SHIP_UPGRADE_RULES[stage].maxTier;
}

export function shipMineSlots(ship: ShipDefinition): number {
  return ship.role === 'allrounder' ? 0 : SHIP_UPGRADE_RULES[shipUpgradeStage(ship)].mineSlots;
}
