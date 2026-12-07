import { applyMarketPurchase, applyMarketSale } from '../../core/economy-quantity';
import type { EconomyResourceId, NpcEconomyState } from '../../core/economy-types';
import type { EconomyMarketService } from './market-service';
import { quantity, cargoFreeFor } from './npc-cargo';
import { observeNpcMarket } from './npc-market-knowledge';

export function buyFromMarket(
  npc: NpcEconomyState,
  markets: EconomyMarketService,
  locationId: string,
  resourceId: EconomyResourceId,
  requested: number,
  day: number,
  cargoCapacity = npc.cargoCapacity
): number {
  const entry = markets.getEntry(locationId, resourceId);
  if (!entry) return 0;
  const affordable = Math.floor(npc.credits / Math.max(1, entry.price));
  const moved = Math.min(
    quantity(requested),
    quantity(entry.stock),
    cargoFreeFor(npc, cargoCapacity),
    Math.max(0, affordable)
  );
  if (moved <= 0) return 0;

  npc.credits -= moved * entry.price;
  applyMarketPurchase(entry, moved);
  npc.cargo[resourceId] = quantity(npc.cargo[resourceId] ?? 0) + moved;
  markets.recalculate(locationId, resourceId);
  observeNpcMarket(npc, markets, locationId, day);
  return moved;
}

export function npcNetSaleUnitPrice(npc: NpcEconomyState, price: number): number {
  if (npc.role === 'miner' || npc.role === 'salvager' || npc.role === 'patrol') {
    return Math.max(1, Math.round(price * 0.9));
  }
  if (npc.role === 'freighter') return Math.max(1, Math.round(price));
  const charter = 'tradeCharter' in npc ? npc.tradeCharter : undefined;
  const multiplier = charter === 'veylan' ? 0.93 : charter === 'mercator' ? 0.935 : 0.94;
  return Math.max(1, Math.round(price * multiplier));
}

export function sellToMarket(
  npc: NpcEconomyState,
  markets: EconomyMarketService,
  locationId: string,
  resourceId: EconomyResourceId,
  day: number,
  requested = Number.POSITIVE_INFINITY
): number {
  const entry = markets.getEntry(locationId, resourceId);
  const aboard = quantity(npc.cargo[resourceId] ?? 0);
  const requestedQuantity = Number.isFinite(requested) ? quantity(requested) : aboard;
  const moved = Math.min(aboard, requestedQuantity);
  if (!entry || moved <= 0) return 0;

  const unitPrice = npcNetSaleUnitPrice(npc, entry.price);
  npc.credits += moved * unitPrice;
  applyMarketSale(entry, moved);
  const remaining = aboard - moved;
  if (remaining > 0) npc.cargo[resourceId] = remaining;
  else delete npc.cargo[resourceId];
  markets.recalculate(locationId, resourceId);
  observeNpcMarket(npc, markets, locationId, day);
  return moved;
}
