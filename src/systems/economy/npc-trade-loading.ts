import type { EconomyResourceDefinition, NpcEconomyState } from '../../core/economy-types';
import { beginNpcAutonomyPhase, ensureNpcAutonomy } from '../npcs/npc-autonomy';
import type { EconomyMarketService } from './market-service';
import type { NpcEconomyServiceOptions } from './npc-economy-types';
import { decisionTravelQuotes, maxAffordableShipment } from './npc-operating-decisions';
import { buyFromMarket } from './npc-market-transactions';
import { planCargoTrade } from './npc-trade-actions';

function completeMixedLoading(
  npc: NpcEconomyState,
  markets: EconomyMarketService,
  resources: readonly EconomyResourceDefinition[],
  day: number,
  options: NpcEconomyServiceOptions
): void {
  const autonomy = ensureNpcAutonomy(npc);
  const pending = autonomy.pendingTrade;
  if (!pending) return;
  const destination = pending.destinationId;
  const plan = planCargoTrade(
    npc,
    markets,
    resources,
    destination,
    decisionTravelQuotes(options.travel?.quoteTravel),
    options.canTrade
  );
  const worker = npc.role === 'miner' || npc.role === 'salvager';
  const capacity = worker ? (npc.normalCargoCapacity ?? npc.cargoCapacity) : npc.cargoCapacity;
  const delivered: string[] = pending.saleResourceId ? [pending.saleResourceId] : [];
  const quote = options.travel?.quoteTravel?.(npc, destination, npc.credits - plan.cost);
  const funded = !options.travel?.quoteTravel || Boolean(quote);
  const profitable = pending.saleResourceId || plan.profit > (quote?.fuelExpense ?? 0);
  if (funded && profitable) {
    for (const lot of plan.lots) {
      const moved = buyFromMarket(
        npc,
        markets,
        npc.locationId,
        lot.resourceId,
        lot.quantity,
        day,
        capacity
      );
      if (moved > 0 && !delivered.includes(lot.resourceId)) delivered.push(lot.resourceId);
    }
  }
  delete autonomy.pendingTrade;
  if (!delivered.length) {
    beginNpcAutonomyPhase(npc, 'thinking');
    return;
  }
  autonomy.delivery = { destinationId: destination, resourceIds: delivered };
  autonomy.pendingDestinationId = destination;
  autonomy.pendingReason = pending.reason;
  beginNpcAutonomyPhase(npc, 'launch-prep');
}

export function completeLoading(
  npc: NpcEconomyState,
  markets: EconomyMarketService,
  resources: readonly EconomyResourceDefinition[],
  day: number,
  options: NpcEconomyServiceOptions
): void {
  const autonomy = ensureNpcAutonomy(npc);
  const pending = autonomy.pendingTrade;
  if (!pending) {
    beginNpcAutonomyPhase(npc, 'thinking');
    return;
  }

  if (pending.reason === 'Handelsroute' || pending.reason === 'Verkaufsroute · Zusatzfracht') {
    completeMixedLoading(npc, markets, resources, day, options);
    return;
  }

  if (options.canTrade?.(npc, pending.destinationId, pending.resourceId) === false) {
    delete autonomy.pendingTrade;
    beginNpcAutonomyPhase(npc, 'thinking');
    return;
  }
  const capacity =
    npc.sideTradePlan && pending.reason === 'Nebenhandel'
      ? (npc.normalCargoCapacity ?? npc.cargoCapacity)
      : npc.cargoCapacity;
  const unitPrice = markets.getEntry(npc.locationId, pending.resourceId)?.price ?? 0;
  const fundedQuantity =
    unitPrice > 0
      ? maxAffordableShipment(
          npc,
          pending.destinationId,
          pending.quantity,
          unitPrice,
          options.travel?.quoteTravel
        )
      : 0;
  const moved = buyFromMarket(
    npc,
    markets,
    npc.locationId,
    pending.resourceId,
    fundedQuantity,
    day,
    capacity
  );
  delete autonomy.pendingTrade;
  if (moved <= 0) {
    if (npc.sideTradePlan) delete npc.sideTradePlan;
    beginNpcAutonomyPhase(npc, 'thinking');
    return;
  }

  autonomy.pendingDestinationId = pending.destinationId;
  autonomy.pendingReason = pending.reason;
  beginNpcAutonomyPhase(npc, 'launch-prep');
}
