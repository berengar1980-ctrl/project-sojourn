import { applyMarketPurchase, applyMarketSale } from '../../core/economy-quantity';
import type {
  EconomyResourceDefinition,
  EconomyResourceId,
  NpcEconomyState,
} from '../../core/economy-types';

import {
  beginNpcAutonomyPhase,
  clearNpcPendingTravel,
  ensureNpcAutonomy,
  ensureNpcPersonality,
  npcDecisionThreshold,
  npcPersonalityTradeWeight,
  scheduleNpcTravel,
} from '../npcs/npc-autonomy';

import type { EconomyMarketService } from './market-service';

import { findNpcResourceSideTrade, type EconomyPoint } from './npc-resource-side-trade';

import { quantity, cargoFreeFor, npcCargoUsed } from './npc-cargo';
import { npcNeedsSafeReturn } from '../npcs/npc-operating-policy';

import { observeNpcMarket, npcKnownMarketViews } from './npc-market-knowledge';

import type { TradeRoute } from './npc-economy-types';
import { chooseNpcWorksite, finishNpcWorksite, type NpcWorkPlanning } from './npc-work-planning';
import {
  maxAffordableShipment,
  evaluateNpcSaleVoyage,
  type NpcTravelQuoteFn,
} from './npc-operating-decisions';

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

function distanceBetween(
  positions: Readonly<Record<string, EconomyPoint>>,
  fromId: string,
  toId: string
): number {
  const from = positions[fromId];
  const to = positions[toId];
  if (!from || !to) return 0;
  return Math.hypot(to.x - from.x, to.y - from.y);
}

interface CargoTradeLot {
  readonly resourceId: EconomyResourceId;
  readonly quantity: number;
  readonly margin: number;
}

interface CargoTradePlan {
  readonly lots: readonly CargoTradeLot[];
  readonly profit: number;
  readonly cost: number;
}

interface CargoTradeCandidate {
  readonly resourceId: EconomyResourceId;
  readonly stock: number;
  readonly price: number;
  readonly margin: number;
}

function tradeCapacity(npc: NpcEconomyState): number {
  return npc.role === 'miner' || npc.role === 'salvager'
    ? (npc.normalCargoCapacity ?? npc.cargoCapacity)
    : npc.cargoCapacity;
}

function tradeCandidates(
  npc: NpcEconomyState,
  markets: EconomyMarketService,
  resources: readonly EconomyResourceDefinition[],
  destinationId: string
): CargoTradeCandidate[] {
  const source = markets.getMarket(npc.locationId);
  const destination = npc.marketIntel?.[destinationId];
  if (!source || !destination || destinationId === npc.locationId) return [];
  const candidates: CargoTradeCandidate[] = [];
  for (const resource of resources) {
    const illegal = resource.legality === 'illegal';
    if (illegal && !('smuggler' in npc && npc.smuggler)) continue;
    if (illegal && (npc.role === 'miner' || npc.role === 'salvager')) continue;
    const buy = source.entries[resource.id];
    const sell = destination.entries[resource.id];
    if (!buy || !sell || buy.stock <= 0 || buy.price <= 0) continue;
    const risk = illegal ? Math.ceil(buy.price * 0.12) : 0;
    const margin = npcNetSaleUnitPrice(npc, sell.price) - buy.price - risk;
    if (margin <= 0) continue;
    candidates.push({
      resourceId: resource.id,
      stock: quantity(buy.stock),
      price: buy.price,
      margin,
    });
  }
  return candidates.sort((a, b) => b.margin - a.margin || a.resourceId.localeCompare(b.resourceId));
}

/** Plan a mixed shipment using only personal market intel and current local stock. */
export function planCargoTrade(
  npc: NpcEconomyState,
  markets: EconomyMarketService,
  resources: readonly EconomyResourceDefinition[],
  destinationId: string,
  quoteTravel?: NpcTravelQuoteFn,
  canTrade?: (npc: NpcEconomyState, locationId: string, resourceId: string) => boolean
): CargoTradePlan {
  let free = cargoFreeFor(npc, tradeCapacity(npc));
  let cost = 0;
  let profit = 0;
  const lots: CargoTradeLot[] = [];
  for (const candidate of tradeCandidates(npc, markets, resources, destinationId)) {
    if (free <= 0) break;
    if (canTrade?.(npc, destinationId, candidate.resourceId) === false) continue;
    const shadow = { ...npc, credits: npc.credits - cost };
    const amount = maxAffordableShipment(
      shadow,
      destinationId,
      Math.min(free, candidate.stock),
      candidate.price,
      quoteTravel
    );
    if (amount <= 0) continue;
    lots.push({ resourceId: candidate.resourceId, quantity: amount, margin: candidate.margin });
    free -= amount;
    cost += amount * candidate.price;
    profit += amount * candidate.margin;
  }
  return { lots, profit, cost };
}

function bestTradeRoute(
  npc: NpcEconomyState,
  markets: EconomyMarketService,
  resources: readonly EconomyResourceDefinition[],
  positions: Readonly<Record<string, EconomyPoint>>,
  day: number,
  quoteTravel?: NpcTravelQuoteFn
): TradeRoute | null {
  let best: TradeRoute | null = null;
  for (const destination of Object.values(npc.marketIntel ?? {})) {
    const id = destination.locationId;
    const plan = planCargoTrade(npc, markets, resources, id, quoteTravel);
    const first = plan.lots[0];
    if (!first) continue;
    const quote = quoteTravel?.(npc, id, npc.credits - plan.cost);
    if (quoteTravel && !quote) continue;
    const profit = plan.profit - (quote?.fuelExpense ?? 0);
    if (profit <= 0) continue;
    const distance = quote?.distance ?? distanceBetween(positions, npc.locationId, id);
    const age = Math.max(0, day - destination.observedDay);
    const score =
      npcPersonalityTradeWeight(npc, profit, distance, age, id) / (1 + distance / 1800);
    if (!best || score > best.score) {
      best = { ...first, destinationId: id, observedDay: destination.observedDay, score };
    }
  }
  return best;
}

function bestSaleLocation(
  npc: NpcEconomyState,
  resourceId: EconomyResourceId,
  positions: Readonly<Record<string, EconomyPoint>>,
  day: number,
  quoteTravel?: NpcTravelQuoteFn
): { locationId: string; price: number; observedDay: number; score: number } | null {
  let best: { locationId: string; price: number; observedDay: number; score: number } | null = null;
  const aboard = Math.max(1, quantity(npc.cargo[resourceId] ?? 0));
  for (const market of Object.values(npc.marketIntel ?? {})) {
    const entry = market.entries[resourceId];
    if (!entry) continue;
    const expectedRevenue = Math.round(entry.price * 0.94) * aboard;
    const distance = distanceBetween(positions, npc.locationId, market.locationId);
    const quote = evaluateNpcSaleVoyage(
      npc,
      market.locationId,
      expectedRevenue,
      distance,
      quoteTravel
    );
    if (!quote) continue;
    const age = Math.max(0, day - market.observedDay);
    const score = npcPersonalityTradeWeight(
      npc,
      quote.netRevenue,
      quote.distance,
      age,
      market.locationId
    );
    if (!best || score > best.score) {
      best = {
        locationId: market.locationId,
        price: entry.price,
        observedDay: market.observedDay,
        score,
      };
    }
  }
  return best;
}

function scheduleTradeLoading(
  npc: NpcEconomyState,
  route: TradeRoute,
  reason: string,
  saleResourceId?: EconomyResourceId
): void {
  const autonomy = ensureNpcAutonomy(npc);
  autonomy.pendingTrade = {
    resourceId: route.resourceId,
    destinationId: route.destinationId,
    quantity: route.quantity,
    reason,
    ...(saleResourceId ? { saleResourceId } : {}),
  };
  beginNpcAutonomyPhase(npc, 'loading');
}

function beginSale(npc: NpcEconomyState, resourceId: EconomyResourceId): void {
  const autonomy = ensureNpcAutonomy(npc);
  autonomy.pendingSaleResourceId = resourceId;
  beginNpcAutonomyPhase(npc, 'unloading');
}

export function beginRest(npc: NpcEconomyState): void {
  clearNpcPendingTravel(npc);
  const autonomy = ensureNpcAutonomy(npc);
  delete autonomy.pendingSaleResourceId;
  beginNpcAutonomyPhase(npc, npc.role === 'patrol' ? 'patrol-rest' : 'resting');
}

export function chooseTraderAction(
  npc: NpcEconomyState,
  markets: EconomyMarketService,
  resources: readonly EconomyResourceDefinition[],
  positions: Readonly<Record<string, EconomyPoint>>,
  day: number,
  quoteTravel?: NpcTravelQuoteFn
): void {
  if (handleCargoSale(npc, positions, day, quoteTravel, markets, resources)) return;

  const route = bestTradeRoute(npc, markets, resources, positions, day, quoteTravel);
  if (!route || route.score <= npcDecisionThreshold(npc)) {
    beginRest(npc);
    return;
  }
  scheduleTradeLoading(npc, route, 'Handelsroute');
}

function sideTradeWorthTaking(
  npc: NpcEconomyState,
  expectedProfit: number,
  costBasis: number
): boolean {
  const personality = ensureNpcPersonality(npc);
  const returnRate = expectedProfit / Math.max(1, costBasis);
  const minimumReturn = 0.05 + (1 - personality.profitDrive) * 0.08 + personality.patience * 0.04;
  return returnRate >= minimumReturn;
}

function returnDamagedWorkerToPort(npc: NpcEconomyState, quoteTravel?: NpcTravelQuoteFn): boolean {
  const worker = npc as NpcEconomyState & { hullHp?: number; hullMaxHp?: number };
  if (!npcNeedsSafeReturn(worker)) return false;
  if (npc.homePortId && npc.homePortId !== npc.locationId) {
    const possible = quoteTravel?.(npc, npc.homePortId, npc.credits);
    if (!quoteTravel || possible) {
      scheduleNpcTravel(npc, npc.homePortId, 'Notwendige Hüllenreparatur');
      return true;
    }
  }
  beginRest(npc);
  return true;
}

function handleWorkerSideTrade(npc: NpcEconomyState): boolean {
  const plan = npc.sideTradePlan;
  if (!plan) return false;
  if (quantity(npc.cargo[plan.resourceId] ?? 0) > 0) {
    if (npc.locationId === plan.tradeLocationId) beginSale(npc, plan.resourceId);
    else scheduleNpcTravel(npc, plan.tradeLocationId, 'Nebenhandel · Verkauf');
    return true;
  }
  delete npc.sideTradePlan;
  return false;
}

/** Compare every cargo lot against every known reachable market before choosing a sale. */
export function handleCargoSale(
  npc: NpcEconomyState,
  positions: Readonly<Record<string, EconomyPoint>>,
  day: number,
  quoteTravel?: NpcTravelQuoteFn,
  markets?: EconomyMarketService,
  resources: readonly EconomyResourceDefinition[] = []
): boolean {
  if (handleDelivery(npc)) return true;
  if (npcCargoUsed(npc) <= 0) return false;
  let best: { resourceId: string; locationId: string; score: number } | null = null;
  for (const [resourceId, amount] of Object.entries(npc.cargo)) {
    if (quantity(amount) <= 0) continue;
    const destination = bestSaleLocation(npc, resourceId, positions, day, quoteTravel);
    if (destination && (!best || destination.score > best.score)) {
      best = { resourceId, locationId: destination.locationId, score: destination.score };
    }
  }
  if (!best) {
    beginRest(npc);
    return true;
  }
  if (npc.locationId === best.locationId) {
    beginSale(npc, best.resourceId);
  } else if (
    !markets ||
    !scheduleSaleWithExtraCargo(
      npc,
      best.locationId,
      best.resourceId,
      markets,
      resources,
      day,
      quoteTravel
    )
  ) {
    scheduleNpcTravel(npc, best.locationId, 'Verkaufsroute');
  }
  return true;
}

function scheduleSaleWithExtraCargo(
  npc: NpcEconomyState,
  destinationId: string,
  resourceId: EconomyResourceId,
  markets: EconomyMarketService,
  resources: readonly EconomyResourceDefinition[],
  day: number,
  quoteTravel?: NpcTravelQuoteFn
): boolean {
  const plan = planCargoTrade(npc, markets, resources, destinationId, quoteTravel);
  const first = plan.lots[0];
  if (!first || plan.profit <= 0) return false;
  scheduleTradeLoading(
    npc,
    { ...first, destinationId, observedDay: day, score: plan.profit },
    'Verkaufsroute · Zusatzfracht',
    resourceId
  );
  return true;
}

function handleDelivery(npc: NpcEconomyState): boolean {
  const autonomy = ensureNpcAutonomy(npc);
  const delivery = autonomy.delivery;
  if (!delivery) return false;
  if (npc.locationId === delivery.destinationId) {
    const resourceId = delivery.resourceIds.find((id) => quantity(npc.cargo[id] ?? 0) > 0);
    if (resourceId) {
      beginSale(npc, resourceId);
      return true;
    }
  }
  delete autonomy.delivery;
  return false;
}

function handleWorkerAtWorksite(npc: NpcEconomyState): boolean {
  if (!npc.workLocationId || npc.locationId !== npc.workLocationId) return false;
  const autonomy = ensureNpcAutonomy(npc);
  autonomy.phase = 'working';
  autonomy.secondsRemaining = 0;
  const state = npc as NpcEconomyState & { activityId?: string; activity?: string };
  state.activityId = npc.role === 'miner' ? 'mining' : 'salvage';
  state.activity = npc.role === 'miner' ? 'Scannen und Ressourcenabbau' : 'Scannen und Bergung';
  return true;
}

function arrangeWorkerJourney(
  npc: NpcEconomyState,
  resources: readonly EconomyResourceDefinition[],
  positions: Readonly<Record<string, EconomyPoint>>,
  day: number,
  quoteTravel?: NpcTravelQuoteFn
): void {
  if (!npc.workLocationId) {
    beginNpcAutonomyPhase(npc, 'working');
    return;
  }
  const plan = findNpcResourceSideTrade(npc, npc.workLocationId, {
    markets: npcKnownMarketViews(npc),
    day,
    resources,
    positions,
    ...(quoteTravel ? { quoteTravel } : {}),
  });
  const funded = plan
    ? quoteTravel?.(npc, plan.tradeLocationId, npc.credits - plan.costBasis)
    : null;
  const netProfit = plan?.expectedProfit ?? 0;
  const viable = !quoteTravel || Boolean(funded);
  if (plan && viable && sideTradeWorthTaking(npc, netProfit, plan.costBasis)) {
    npc.sideTradePlan = plan;
    const route: TradeRoute = {
      resourceId: plan.resourceId,
      destinationId: plan.tradeLocationId,
      quantity: plan.quantity,
      margin: Math.max(1, Math.round(plan.expectedProfit / Math.max(1, plan.quantity))),
      observedDay: day,
      score: plan.expectedProfit,
    };
    scheduleTradeLoading(npc, route, 'Nebenhandel');
    return;
  }
  scheduleNpcTravel(npc, npc.workLocationId, 'Arbeitsflug');
}

export function chooseWorkerAction(
  npc: NpcEconomyState,
  markets: EconomyMarketService,
  resources: readonly EconomyResourceDefinition[],
  positions: Readonly<Record<string, EconomyPoint>>,
  day: number,
  quoteTravel?: NpcTravelQuoteFn,
  planning?: NpcWorkPlanning
): void {
  ensureNpcAutonomy(npc);
  if (returnDamagedWorkerToPort(npc, quoteTravel)) return;
  if (handleWorkerSideTrade(npc)) return;
  if (handleCargoSale(npc, positions, day, quoteTravel, markets, resources)) return;
  if (
    planning &&
    npc.workLocationId &&
    !planning.sites.some((site) => site.id === npc.workLocationId && site.role === npc.role)
  ) {
    finishNpcWorksite(npc);
  }
  if (planning && !npc.workLocationId) {
    const candidate = chooseNpcWorksite(npc, planning, resources, positions, quoteTravel, day);
    if (!candidate) {
      beginRest(npc);
      return;
    }
    npc.workLocationId = candidate.site.id;
    npc.workResourceIds = candidate.resourceIds;
  }
  if (handleWorkerAtWorksite(npc)) return;
  arrangeWorkerJourney(npc, resources, positions, day, quoteTravel);
}
