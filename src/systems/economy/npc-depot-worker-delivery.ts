import type { NpcEconomyState } from '../../core/economy-types';
import { LOGISTICS_DEPOT_IDS, isLogisticsDepotId } from '../../core/logistics-depot';
import { beginNpcAutonomyPhase, scheduleNpcTravel } from '../npcs/npc-autonomy';
import { npcNeedsSafeReturn } from '../npcs/npc-operating-policy';
import type { EconomyPoint } from './npc-economy-types';
import { quantity } from './npc-cargo';
import { npcMarketConfidence } from './npc-market-knowledge';
import { npcNetSaleUnitPrice } from './npc-market-transactions';
import {
  depotStockSource,
  planDepotDelivery,
  storeDepotLot,
  type DepotPricingOptions,
  type DepotDeliveryLot,
} from './logistics-depot-transactions';
import type { NpcTravelQuoteFn } from './npc-operating-decisions';
import type { WorkerDepotDecision } from './npc-depot-logistics-types';

interface WorkerDepotOptions extends Omit<DepotPricingOptions, 'depotId'> {
  readonly positions: Readonly<Record<string, EconomyPoint>>;
  readonly onDecision?: (decision: WorkerDepotDecision) => void;
}

function distance(options: WorkerDepotOptions, a: string, b: string): number {
  const from = options.positions[a];
  const to = options.positions[b];
  return from && to ? Math.hypot(from.x - to.x, from.y - to.y) : 0;
}

function returnDistance(npc: NpcEconomyState, options: WorkerDepotOptions, id: string): number {
  const work = npc.workLocationId ?? npc.lastWorkLocationId;
  return work ? distance(options, id, work) : 0;
}

/** Net revenue per estimated travel/turnaround time, not simply the highest unit price. */
function routeScore(
  npc: NpcEconomyState,
  options: WorkerDepotOptions,
  id: string,
  payout: number,
  quoteTravel?: NpcTravelQuoteFn
): number {
  const travel = id === npc.locationId ? undefined : quoteTravel?.(npc, id, npc.credits);
  if (id !== npc.locationId && quoteTravel && !travel) return 0;
  const length = travel?.distance ?? distance(options, npc.locationId, id);
  const returning = returnDistance(npc, options, id);
  const fallbackRate = 'fuelUse' in npc ? Math.max(0.1, Number(npc.fuelUse)) * 0.25 : 0.25;
  const fuelRate = travel && length > 0 ? travel.fuelExpense / length : fallbackRate;
  const expense = (travel?.fuelExpense ?? length * fuelRate) + returning * fuelRate;
  return Math.max(0, payout - expense) / (600 + length + returning);
}

function directSaleScore(
  npc: NpcEconomyState,
  options: WorkerDepotOptions,
  day: number,
  quoteTravel?: NpcTravelQuoteFn
): number {
  let best = 0;
  for (const market of Object.values(npc.marketIntel ?? {})) {
    const revenue = Object.entries(npc.cargo).reduce((sum, [id, amount]) => {
      const entry = market.entries[id];
      return sum + (entry ? quantity(amount) * npcNetSaleUnitPrice(npc, entry.price) : 0);
    }, 0);
    const expected = revenue * npcMarketConfidence(market.observedDay, day);
    best = Math.max(best, routeScore(npc, options, market.locationId, expected, quoteTravel));
  }
  return best;
}

function unload(
  npc: NpcEconomyState,
  options: DepotPricingOptions,
  lots: readonly DepotDeliveryLot[],
  payout: number
): boolean {
  const source = depotStockSource(options.depotId);
  if (!Number.isSafeInteger(npc.credits + payout)) return false;
  for (const lot of lots) {
    const pool = options.pools[lot.resourceId]!;
    if (
      quantity(npc.cargo[lot.resourceId] ?? 0) < lot.quantity ||
      !Number.isSafeInteger((pool.physicalStocks?.[source] ?? 0) + lot.quantity) ||
      !Number.isSafeInteger((pool.depotCostBasis?.[source] ?? 0) + lot.payout)
    )
      return false;
  }
  for (const lot of lots) {
    const remaining = quantity(npc.cargo[lot.resourceId] ?? 0) - lot.quantity;
    if (remaining > 0) npc.cargo[lot.resourceId] = remaining;
    else delete npc.cargo[lot.resourceId];
    storeDepotLot(options, lot);
  }
  npc.credits += payout;
  beginNpcAutonomyPhase(npc, 'resting');
  return true;
}

function bestDepotDelivery(
  npc: NpcEconomyState,
  options: WorkerDepotOptions,
  quoteTravel?: NpcTravelQuoteFn
) {
  let best:
    | { pricing: DepotPricingOptions; lots: DepotDeliveryLot[]; payout: number; score: number }
    | undefined;
  for (const depotId of LOGISTICS_DEPOT_IDS.filter((id) => options.positions[id])) {
    if (npc.locationId === depotId && npc.autonomy?.depotVisit === 'complete') continue;
    const pricing = { ...options, depotId };
    const lots = planDepotDelivery(pricing, (id) => quantity(npc.cargo[id] ?? 0));
    const payout = lots.reduce((sum, lot) => sum + lot.payout, 0);
    if (!payout) continue;
    const score = routeScore(npc, options, depotId, payout, quoteTravel);
    if (!best || score > best.score) best = { pricing, lots, payout, score };
  }
  return best;
}

export function chooseWorkerDepotDelivery(
  npc: NpcEconomyState,
  options: WorkerDepotOptions,
  day: number,
  quoteTravel?: NpcTravelQuoteFn
): boolean {
  if (
    !['miner', 'salvager', 'patrol'].includes(npc.role) ||
    npc.sideTradePlan ||
    npc.autonomy?.delivery ||
    ('pirate' in npc && npc.pirate) ||
    !Object.values(npc.cargo).some((amount) => amount > 0) ||
    npcNeedsSafeReturn(npc as NpcEconomyState & { hullHp?: number; hullMaxHp?: number })
  )
    return false;
  const direct = directSaleScore(npc, options, day, quoteTravel);
  const best = bestDepotDelivery(npc, options, quoteTravel);
  const depotScore = best?.score ?? 0;
  options.onDecision?.({
    role: npc.role,
    marketScore: direct,
    depotScore,
    outcome: depotScore > direct ? 'depot' : direct > 0 ? 'market' : 'no-viable-depot',
  });
  if (!best || depotScore <= direct) return false;
  if (npc.locationId === best.pricing.depotId && isLogisticsDepotId(npc.locationId)) {
    return unload(npc, best.pricing, best.lots, best.payout);
  }
  scheduleNpcTravel(npc, best.pricing.depotId, 'Depot · Warenanlieferung');
  return true;
}

export function unloadWorkerAtDepot(npc: NpcEconomyState, options: WorkerDepotOptions): boolean {
  if (
    !isLogisticsDepotId(npc.locationId) ||
    !['miner', 'salvager', 'patrol'].includes(npc.role) ||
    ('pirate' in npc && npc.pirate)
  )
    return false;
  const pricing = { ...options, depotId: npc.locationId };
  const lots = planDepotDelivery(pricing, (id) => quantity(npc.cargo[id] ?? 0));
  const payout = lots.reduce((sum, lot) => sum + lot.payout, 0);
  return payout > 0 && unload(npc, pricing, lots, payout);
}
