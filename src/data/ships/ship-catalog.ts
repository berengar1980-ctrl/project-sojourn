import type { ShipDefinition, ShipRole } from '../../core/ship-types';
import { freighterVariantShips } from './freighter-variant-ships';
import { minerVariantShips } from './miner-variant-ships';
import { patrolVariantShips } from './patrol-variant-ships';
import { playerVariantShips } from './player-variant-ships';
import { salvageVariantShips } from './salvage-variant-ships';

export type ShipAvailability = 'player' | 'npc' | 'special';

export interface CatalogShip extends ShipDefinition {
  readonly availability: ShipAvailability;
}

export function withShipAvailability(
  ships: readonly ShipDefinition[],
  availability: ShipAvailability
): CatalogShip[] {
  return ships.map((ship) => ({ ...ship, availability }));
}

/** Static availability is defined once, independently of runtime services. */
export const standardShipCatalog: readonly CatalogShip[] = [
  ...withShipAvailability(
    [...patrolVariantShips, ...minerVariantShips, ...salvageVariantShips, ...freighterVariantShips],
    'npc'
  ),
  ...withShipAvailability(playerVariantShips, 'player'),
];

export function selectCatalogShips(
  catalog: readonly CatalogShip[],
  availability: ShipAvailability,
  role?: ShipRole
): readonly CatalogShip[] {
  return catalog.filter(
    (ship) => ship.availability === availability && (role === undefined || ship.role === role)
  );
}
