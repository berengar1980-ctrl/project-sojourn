import type { EconomyResourceDefinition, EconomyResourcePool } from '../../core/economy-types';
import { isLogisticsDepotId, type DepotDeliveryQuote } from '../../core/logistics-depot';
import { visibleCargoQuantity } from '../../core/player-cargo';
import type { ShipRole } from '../../core/ship-types';
import type { EconomyMarketService } from './market-service';
import { notifyPlayerSale, type PlayerTradeService } from './player-trade-service';

export interface DepotPricingOptions {
  readonly depotId: string;
  readonly markets: EconomyMarketService;
  readonly pools: Readonly<Record<string, EconomyResourcePool>>;
  readonly resources: readonly EconomyResourceDefinition[];
}

interface DepotDeliveryOptions extends DepotPricingOptions {
  readonly role: ShipRole;
  readonly trade: PlayerTradeService;
}

export interface DepotDeliveryLot {
  readonly resourceId: string;
  readonly quantity: number;
  readonly payout: number;
}

export function depotStockSource(depotId: string): string {
  return 'depot-stock:' + depotId;
}

function stockOf(options: DepotPricingOptions, resourceId: string): number {
  return options.pools[resourceId]?.physicalStocks?.[depotStockSource(options.depotId)] ?? 0;
}

/** Published sector quote: 15% logistics margin, independent of stored quantity. */
export function sectorDepotUnitPrice(
  markets: EconomyMarketService,
  resource: EconomyResourceDefinition
): number {
  const prices = markets
    .snapshot()
    .flatMap((market) => (market.entries[resource.id] ? [market.entries[resource.id]!.price] : []));
  const reference = prices.length
    ? prices.reduce((sum, price) => sum + price, 0) / prices.length
    : resource.basePrice;
  return Math.max(1, Math.round(reference * 0.85));
}

export function priceForDelivery(
  options: DepotPricingOptions,
  resource: EconomyResourceDefinition
): number {
  return sectorDepotUnitPrice(options.markets, resource);
}

/** Quote legal cargo against current stock without a depot cash limit. */
export function planDepotDelivery(
  options: DepotPricingOptions,
  available: (id: string) => number
): DepotDeliveryLot[] {
  if (!isLogisticsDepotId(options.depotId)) return [];
  return options.resources.flatMap((resource) => {
    if (resource.legality !== 'legal' || !options.pools[resource.id]) return [];
    const quantity = available(resource.id);
    if (quantity <= 0) return [];
    const price = priceForDelivery(options, resource);
    const payout = quantity * price;
    if (quantity <= 0 || !Number.isSafeInteger(payout)) return [];
    return [{ resourceId: resource.id, quantity, payout }];
  });
}

function deliveryLots(options: DepotDeliveryOptions): DepotDeliveryLot[] {
  if (options.role === 'freighter') return [];
  return planDepotDelivery(options, (id) => {
    const lot = options.trade.player.cargo[id];
    return lot ? visibleCargoQuantity(lot) : 0;
  });
}

/** Shared stock mutation, after the caller validates and removes the cargo. */
export function storeDepotLot(options: DepotPricingOptions, lot: DepotDeliveryLot): void {
  const pool = options.pools[lot.resourceId]!;
  const source = depotStockSource(options.depotId);
  const stocks = (pool.physicalStocks ??= {});
  stocks[source] = (stocks[source] ?? 0) + lot.quantity;
  const basis = (pool.depotCostBasis ??= {});
  basis[source] = (basis[source] ?? 0) + lot.payout;
}

function summarize(
  options: DepotDeliveryOptions,
  lots: readonly DepotDeliveryLot[]
): DepotDeliveryQuote {
  return {
    depotId: options.depotId,
    eligible: isLogisticsDepotId(options.depotId) && options.role !== 'freighter',
    stock: isLogisticsDepotId(options.depotId)
      ? options.resources.reduce((sum, resource) => sum + stockOf(options, resource.id), 0)
      : 0,
    quantity: lots.reduce((sum, lot) => sum + lot.quantity, 0),
    payout: lots.reduce((sum, lot) => sum + lot.payout, 0),
  };
}

export function quoteDepotDelivery(options: DepotDeliveryOptions): DepotDeliveryQuote {
  return summarize(options, deliveryLots(options));
}

/** Move existing cargo into the resource pool's physical stock, never into its reserve. */
export function deliverPlayerDepotCargo(options: DepotDeliveryOptions): DepotDeliveryQuote | null {
  const lots = deliveryLots(options);
  const quote = summarize(options, lots);
  const player = options.trade.player;
  if (
    !lots.length ||
    !Number.isSafeInteger(quote.payout) ||
    !Number.isSafeInteger(player.credits + quote.payout)
  ) {
    return null;
  }
  const source = depotStockSource(options.depotId);
  for (const lot of lots) {
    const pool = options.pools[lot.resourceId]!;
    if (!Number.isSafeInteger(stockOf(options, lot.resourceId) + lot.quantity)) return null;
    if (!Number.isSafeInteger((pool.depotCostBasis?.[source] ?? 0) + lot.payout)) return null;
    const cargo = player.cargo[lot.resourceId]!;
    if (
      !Number.isSafeInteger(cargo.qty) ||
      !Number.isFinite(cargo.totalCost) ||
      cargo.totalCost < 0
    )
      return null;
    if (!pool) return null;
  }
  // All lots have been validated synchronously; the authoritative cargo service removes them.
  for (const lot of lots) {
    if (!options.trade.removeCargo(lot.resourceId, lot.quantity))
      throw new Error('Depot cargo changed');
    storeDepotLot(options, lot);
  }
  options.trade.grantCredits(quote.payout);
  for (const lot of lots) notifyPlayerSale(player, lot.resourceId);
  return quote;
}
