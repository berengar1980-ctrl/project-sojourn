import type { ShipDefinition, ShipComponentType } from '../../core/ship-types';
import { getShipComponent, type InstalledShipComponents } from './ship-component-service';
import { SHIP_UPGRADE_RULES, shipUpgradeStage } from '../../data/ships/ship-upgrade-rules';
import { shipPurchasePrice } from './ship-ownership-service';

/** Canonical hull + equipment purchase estimate; no wallet or career state is mutated. */
export function fleetShipPurchaseCost(
  ship: ShipDefinition,
  installed: InstalledShipComponents
): number {
  const basePrice = shipPurchasePrice(ship);
  let total = basePrice;
  for (const stage of [2, 3] as const) {
    if (stage <= shipUpgradeStage(ship)) total += basePrice * SHIP_UPGRADE_RULES[stage].cost;
  }
  for (const [type, ids] of Object.entries(installed)) {
    for (const id of ids) {
      if (!id) continue;
      const component = getShipComponent(type as ShipComponentType, id);
      if (!component) throw new Error('Unbekannte Komponente: ' + id);
      total += component.cost;
    }
  }
  return total;
}
