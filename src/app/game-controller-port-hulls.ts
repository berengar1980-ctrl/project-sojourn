import type { ShipDefinition } from '../core/ship-types';
import { shipUpgradeStage } from '../data/ships/ship-upgrade-rules';
import { shipUpgradePrice } from '../systems/ships/ship-ownership-service';
import {
  getPlayerShipDefinitions,
  resolveShipGameplayStats,
  shipPurchasePrice,
  type ShipOwnershipService,
} from '../systems/ships';

/** Derived shipyard display; authoritatively owned hull state stays in the ownership service. */
export function portHullOffers(ship: ShipDefinition, ownership: ShipOwnershipService) {
  return {
    upgrade: ownership.owns(ship.id)
      ? {
          stage: shipUpgradeStage(ship),
          cost: shipUpgradePrice(ship),
          designId: ship.designId ?? ship.id,
          designs: getPlayerShipDefinitions(ship.role)
            .filter((design) => design.nominalLengthMeters === ship.nominalLengthMeters)
            .map((design) => ({ id: design.id, name: design.name })),
        }
      : undefined,
    ships: getPlayerShipDefinitions()
      .filter((offer) => offer.role !== 'allrounder' || ownership.owns(offer.id))
      .map((base) => ownership.resolve(base.id) ?? base)
      .map((offer) => {
        const stats = resolveShipGameplayStats(offer);
        return {
          id: offer.id,
          name: offer.name,
          role: offer.role,
          price: shipPurchasePrice(offer),
          owned: ownership.owns(offer.id),
          active: ship.id === offer.id,
          spriteUrl: offer.sprite.assetUrl,
          lengthMeters: offer.nominalLengthMeters,
          cargoCapacityTons: stats.cargoCapacityTons,
          speed: stats.cruiseSpeed,
          hullMaxHp: stats.hullPoints,
          shieldMaxHp: Math.round(offer.sprite.hardpoints.shield.maxHp * stats.shieldModifier),
          weaponSlots: stats.weaponSlots,
          crewBerths: stats.crewBerths,
          maxComponentTier: stats.maxComponentTier,
        };
      }),
  };
}

export const PORT_SHIPYARD_COMPONENT_TYPES = [
  'reactor',
  'engine',
  'shield',
  'hull',
  'armor',
  'sensor',
  'weapon',
  'mine',
  'tractor',
  'cargo',
  'mining',
  'salvage',
] as const;
