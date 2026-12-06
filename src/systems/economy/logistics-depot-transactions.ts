import type { EconomyResourceDefinition, EconomyResourcePool } from '../../core/economy-types';
import { isLogisticsDepotId, type DepotDeliveryQuote } from '../../core/logistics-depot';
import { visibleCargoQuantity } from '../../core/player-cargo';
import type { ShipRole } from '../../core/ship-types';
import type { EconomyMarketService } from './market-service';
import { notifyPlayerSale, type PlayerTradeService } from './player-trade-service';

interface DepotDeliveryOptions {
  readonly depotId: string;
  readonly role: ShipRole;
  readonly trade: PlayerTradeService;
  readonly markets: EconomyMarketService;
  readonly pools: Readonly<Record<string, EconomyResourcePool>>;
  readonly resources: readonly EconomyResourceDefinition[];
}

interface DepotDeliveryLot {
  readonly resourceId: string;
  readonly quantity: number;
  readonly payout: number;
}

export function depotStockSource(depotId: string): string {
  return 'depot-stock:' + depotId;
}

function stockOf(options: DepotDeliveryOptions, resourceId: string): number {
  return options.pools[resourceId]?.physicalStocks?.[depotStockSource(options.depotId)] ?? 0;
}

function priceForDelivery(
  options: DepotDeliveryOptions,
  resource: EconomyResourceDefinition
): number {
  const prices = options.markets
    .snapshot()
    .flatMap((market) => (market.entries[resource.id] ? [market.entries[resource.id]!.price] : []));
  const reference = prices.length
    ? prices.reduce((sum, price) => sum + price, 0) / prices.length
    : resource.basePrice;
  // Initial calibration: 65% of the sector mean at zero stock, declining with backlog.
  const scale = Math.max(100, Math.round(240000 / resource.basePrice));
  const stock = stockOf(options, resource.id);
  return Math.max(0, Math.floor((reference * 0.65) / (1 + stock / scale)));
}

function deliveryLots(options: DepotDeliveryOptions): DepotDeliveryLot[] {
  if (!isLogisticsDepotId(options.depotId) || options.role === 'freighter') return [];
  return options.resources.flatMap((resource) => {
    const lot = options.trade.player.cargo[resource.id];
    if (!lot || resource.legality !== 'legal' || !options.pools[resource.id]) return [];
    const quantity = visibleCargoQuantity(lot);
    const price = priceForDelivery(options, resource);
    const payout = quantity * price;
    return quantity > 0 && payout > 0 && Number.isSafeInteger(payout)
      ? [{ resourceId: resource.id, quantity, payout }]
      : [];
  });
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
    const pool = options.pools[lot.resourceId]!;
    const stocks = (pool.physicalStocks ??= {});
    stocks[source] = (stocks[source] ?? 0) + lot.quantity;
    const basis = (pool.depotCostBasis ??= {});
    basis[source] = (basis[source] ?? 0) + lot.payout;
  }
  options.trade.grantCredits(quote.payout);
  for (const lot of lots) notifyPlayerSale(player, lot.resourceId);
  return quote;
}
