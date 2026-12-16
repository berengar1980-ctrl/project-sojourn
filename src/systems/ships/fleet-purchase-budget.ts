import type { ShipDefinition, ShipComponentType } from '../../core/ship-types';
import { getShipComponent, type InstalledShipComponents } from './ship-component-service';
import { shipPurchasePrice } from './ship-ownership-service';

/** Canonical hull + equipment purchase estimate; no wallet or career state is mutated. */
export function fleetShipPurchaseCost(
  ship: ShipDefinition,
  installed: InstalledShipComponents
): number {
  let total = shipPurchasePrice(ship);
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
