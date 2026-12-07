import type { EconomyResourceDefinition, EconomyResourcePool } from '../../core/economy-types';
import { quantity } from './npc-cargo';
import { depotStockSource } from './logistics-depot-transactions';

export interface DepotPickupLot {
  readonly resourceId: string;
  readonly quantity: number;
  readonly cost: number;
}

function affordableQuantity(stock: number, basis: number, limit: number, credits: number): number {
  let low = 0;
  let high = Math.min(stock, limit);
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    if (Math.round((basis * mid) / stock) <= credits) low = mid;
    else high = mid - 1;
  }
  return low;
}

/** One shared quote for player and NPC, using the exact proportional stock cost basis. */
export function planDepotPickup(
  pools: Readonly<Record<string, EconomyResourcePool>>,
  resources: readonly EconomyResourceDefinition[],
  depotId: string,
  capacity: number,
  credits: number
): DepotPickupLot[] {
  let free = quantity(capacity);
  let budget = quantity(credits);
  const source = depotStockSource(depotId);
  const lots: DepotPickupLot[] = [];
  for (const resource of resources) {
    if (!free) break;
    if (resource.legality !== 'legal') continue;
    const pool = pools[resource.id];
    const stock = quantity(pool?.physicalStocks?.[source] ?? 0);
    if (!stock) continue;
    const basis = quantity(pool?.depotCostBasis?.[source] ?? 0);
    const moved = affordableQuantity(stock, basis, free, budget);
    if (!moved) continue;
    const cost = Math.min(basis, Math.round((basis * moved) / stock));
    lots.push({ resourceId: resource.id, quantity: moved, cost });
    budget -= cost;
    free -= moved;
  }
  return lots;
}
