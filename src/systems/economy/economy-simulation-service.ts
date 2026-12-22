import { piratePortFaction } from '../../core/pirate-ports';
import { clamp } from '../../core/numeric-geometry';
import { createMulberryRandom as seededRandom } from '../../core/seeded-random';
import { wholeQuantity as quantity } from '../../core/economy-quantity';
import type {
  EconomyCargoHold,
  EconomyMarketState,
  EconomyResourceDefinition,
  EconomyResourceId,
  EconomyResourcePool,
  PlayerEconomyState,
} from '../../core/economy-types';
import type { EconomyMarketService } from './market-service';
import { resourceBalanceReport, type ResourceBalanceReport } from './resource-balance-report';
import { dailyProductionBudget, supplyDailyCombatBuffer } from './physical-reserve-policy';
import {
  captureCareerResourcePools,
  stageCareerResourcePools,
  type CareerResourcePoolCheckpoint,
} from './career-resource-pool-checkpoint';

function playerQuantity(player: PlayerEconomyState, resourceId: EconomyResourceId): number {
  return quantity(player.cargo[resourceId]?.qty ?? 0);
}

function marketQuantity(market: EconomyMarketState, resourceId: EconomyResourceId): number {
  return quantity(market.entries[resourceId]?.stock ?? 0);
}

function npcQuantity(npcs: readonly EconomyCargoHold[], resourceId: EconomyResourceId): number {
  return npcs.reduce((sum, npc) => sum + quantity(npc.cargo[resourceId] ?? 0), 0);
}

function initialPools(
  resources: readonly EconomyResourceDefinition[],
  markets: readonly EconomyMarketState[],
  player: PlayerEconomyState,
  npcs: readonly EconomyCargoHold[]
): Record<EconomyResourceId, EconomyResourcePool> {
  const pools: Record<EconomyResourceId, EconomyResourcePool> = {};
  for (const resource of resources) {
    let target = playerQuantity(player, resource.id) + npcQuantity(npcs, resource.id);
    for (const market of markets) target += marketQuantity(market, resource.id);
    pools[resource.id] = {
      target,
      reserve: 0,
      externalImports: 0,
      recordedLosses: 0,
    };
  }
  return pools;
}

function totalResource(
  resourceId: EconomyResourceId,
  markets: readonly EconomyMarketState[],
  player: PlayerEconomyState,
  npcs: readonly EconomyCargoHold[],
  pool: EconomyResourcePool
): number {
  let total =
    quantity(pool.reserve) + playerQuantity(player, resourceId) + npcQuantity(npcs, resourceId);
  for (const market of markets) total += marketQuantity(market, resourceId);
  total += quantity(pool.combatBuffer ?? 0);
  for (const amount of Object.values(pool.physicalStocks ?? {})) total += quantity(amount);
  return total;
}

function weightedPick(
  markets: readonly EconomyMarketState[],
  resourceId: EconomyResourceId,
  random: () => number
): EconomyMarketState | null {
  const candidates = markets
    .filter((market) => !market.produces.has(resourceId) && marketQuantity(market, resourceId) > 0)
    .map((market) => ({
      market,
      weight:
        (market.needs.has(resourceId) ? 4 : 1) * Math.max(1, marketQuantity(market, resourceId)),
    }));
  if (candidates.length === 0) return null;

  const total = candidates.reduce((sum, candidate) => sum + candidate.weight, 0);
  let roll = random() * total;
  for (const candidate of candidates) {
    roll -= candidate.weight;
    if (roll <= 0) return candidate.market;
  }
  return candidates[0]!.market;
}

function consumeToReserve(
  resourceId: EconomyResourceId,
  wanted: number,
  markets: readonly EconomyMarketState[],
  pool: EconomyResourcePool,
  random: () => number
): number {
  let remaining = quantity(wanted);
  let consumed = 0;

  while (remaining > 0) {
    const market = weightedPick(markets, resourceId, random);
    if (!market) break;
    const entry = market.entries[resourceId]!;
    const moved = Math.min(remaining, quantity(entry.stock), Math.max(1, Math.ceil(remaining / 3)));
    entry.stock -= moved;
    pool.reserve += moved;
    consumed += moved;
    remaining -= moved;
  }
  return consumed;
}

/** Recycle the day's consumption and gradually return accumulated reserve. */
function produceFromReserve(
  resourceId: EconomyResourceId,
  markets: readonly EconomyMarketState[],
  pool: EconomyResourcePool,
  random: () => number,
  consumed: number
): number {
  const backlog = Math.max(0, pool.reserve - consumed);
  const wanted = consumed + Math.ceil(backlog / 20);
  const budget = Math.min(dailyProductionBudget(pool), wanted);
  if (budget <= 0) return 0;

  const producers = markets.flatMap((market) => {
    const entry = market.entries[resourceId];
    if (!entry || !market.produces.has(resourceId)) return [];
    const weight = Math.max(1, Math.floor(4 + random() * 8 + entry.production * 5));
    return [{ entry, weight }];
  });
  let remainingWeight = producers.reduce((sum, producer) => sum + producer.weight, 0);
  let remaining = budget;
  for (const { entry, weight } of producers) {
    const moved = Math.min(remaining, Math.ceil((remaining * weight) / remainingWeight));
    pool.reserve -= moved;
    entry.stock += moved;
    remaining -= moved;
    remainingWeight -= weight;
  }
  return budget - remaining;
}

function legalStabilization(
  resourceId: EconomyResourceId,
  markets: readonly EconomyMarketState[],
  player: PlayerEconomyState,
  npcs: readonly EconomyCargoHold[],
  pool: EconomyResourcePool
): number {
  if (pool.target <= 0) return 0;
  const current = totalResource(resourceId, markets, player, npcs, pool);
  const deficit = Math.max(0, Math.floor(pool.target - current));
  if (deficit < Math.max(2, Math.floor(pool.target * 0.01))) return 0;

  const recovery = Math.min(
    deficit,
    Math.max(1, Math.floor(pool.target * 0.0045), Math.ceil(deficit * 0.1))
  );
  pool.reserve += recovery;
  pool.externalImports += recovery;
  return recovery;
}

function illegalStabilization(
  resourceId: EconomyResourceId,
  markets: readonly EconomyMarketState[],
  player: PlayerEconomyState,
  npcs: readonly EconomyCargoHold[],
  pool: EconomyResourcePool
): number {
  if (pool.target <= 0) return 0;
  const current = totalResource(resourceId, markets, player, npcs, pool);
  const ratio = current / pool.target;
  if (ratio > 0.9) return 0;

  const ceiling = Math.floor(pool.target * 1.1);
  const wanted = Math.min(
    Math.max(0, ceiling - current),
    Math.max(1, Math.ceil((pool.target - current) * 0.12))
  );
  if (wanted <= 0) return 0;

  const pirateMarkets = markets.filter(
    (market) => piratePortFaction(market.locationId) && market.entries[resourceId]
  );
  const producers = pirateMarkets.filter((market) => market.produces.has(resourceId));
  const sources = producers.length > 0 ? producers : pirateMarkets;
  if (sources.length === 0) return 0;
  const market = [...sources].sort(
    (first, second) => marketQuantity(first, resourceId) - marketQuantity(second, resourceId)
  )[0]!;
  market.entries[resourceId]!.stock += wanted;
  pool.externalImports += wanted;
  return wanted;
}

function driftDemand(
  market: EconomyMarketState,
  resourceId: EconomyResourceId,
  random: () => number
) {
  const entry = market.entries[resourceId];
  if (!entry) return;
  const role =
    (market.needs.has(resourceId) ? 0.018 : 0) - (market.produces.has(resourceId) ? 0.01 : 0);
  const noise = (random() - 0.5) * 0.024;
  entry.demand = clamp(entry.demand + role + noise, 0.05, 1);
}

export interface EconomySimulationService {
  exportState(): CareerResourcePoolCheckpoint;
  readonly currentDay: number;
  readonly pools: Readonly<Record<EconomyResourceId, EconomyResourcePool>>;
  getResourceTotal(resourceId: EconomyResourceId): number;
  getResourceBalance(): readonly ResourceBalanceReport[];
  allocatePhysicalResource(resourceId: EconomyResourceId, amount: number): number;
  returnAllocatedResource(resourceId: EconomyResourceId, amount: number): void;
  fundPhysicalStock(
    resourceId: EconomyResourceId,
    sourceId: string,
    amount: number,
    combat?: boolean
  ): number;
  withdrawPhysicalStock(resourceId: EconomyResourceId, sourceId: string, amount: number): number;
  getPhysicalStock(resourceId: EconomyResourceId, sourceId: string): number | undefined;
  registerInitialPhysicalStock(resourceId: string, sourceId: string, amount: number): number;
  releasePhysicalStock(sourceId: string): void;
  losePhysicalStock(resourceId: string, sourceId: string, amount: number): number;
  refillCombatBuffer(resourceId: EconomyResourceId, target: number): number;
  createMinedResource(resourceId: EconomyResourceId, amount: number): number;
  advanceDay(day: number): void;
  advanceNextDay(): void;
}

function createPhysicalStockTransactions(pools: Record<EconomyResourceId, EconomyResourcePool>) {
  // These transactions never trigger artificial market consumption. Field objects
  // are funded before collection; only actual collected cargo leaves their stock.
  const fundPhysicalStock: EconomySimulationService['fundPhysicalStock'] = (
    resourceId,
    sourceId,
    amount,
    combat = false
  ) => {
    const pool = pools[resourceId];
    if (!pool || !sourceId) return 0;
    const stocks = (pool.physicalStocks ??= {});
    const available = combat ? quantity(pool.combatBuffer ?? 0) : quantity(pool.reserve);
    const moved = Math.min(quantity(amount), available);
    if (!moved) {
      if (!Object.hasOwn(stocks, sourceId)) stocks[sourceId] = 0;
      return 0;
    }
    if (combat) pool.combatBuffer = available - moved;
    else pool.reserve -= moved;
    stocks[sourceId] = quantity(Object.hasOwn(stocks, sourceId) ? stocks[sourceId]! : 0) + moved;
    return moved;
  };
  const withdrawPhysicalStock: EconomySimulationService['withdrawPhysicalStock'] = (
    resourceId,
    sourceId,
    amount
  ) => {
    const stocks = pools[resourceId]?.physicalStocks;
    if (!stocks || !Object.hasOwn(stocks, sourceId)) return 0;
    const moved = Math.min(quantity(amount), quantity(stocks[sourceId]!));
    stocks[sourceId]! -= moved;
    return moved;
  };
  const releasePhysicalStock = (sourceId: string): void => {
    for (const pool of Object.values(pools)) {
      const stocks = pool.physicalStocks;
      if (!stocks || !Object.hasOwn(stocks, sourceId)) continue;
      pool.reserve += quantity(stocks[sourceId]!);
      delete stocks[sourceId];
    }
  };
  const refillCombatBuffer = (resourceId: string, target: number): number => {
    const pool = pools[resourceId];
    if (!pool) return 0;
    const current = quantity(pool.combatBuffer ?? 0);
    const moved = Math.min(quantity(pool.reserve), Math.max(0, quantity(target) - current));
    pool.reserve -= moved;
    pool.combatBuffer = current + moved;
    return moved;
  };

  const getPhysicalStock = (resourceId: string, sourceId: string): number | undefined => {
    const stocks = pools[resourceId]?.physicalStocks;
    return stocks && Object.hasOwn(stocks, sourceId) ? stocks[sourceId] : undefined;
  };

  const registerInitialPhysicalStock = (
    resourceId: string,
    sourceId: string,
    amount: number
  ): number => {
    const pool = pools[resourceId];
    if (!pool || !sourceId) return 0;
    const existing = getPhysicalStock(resourceId, sourceId);
    if (existing !== undefined) return existing;
    const initial = quantity(amount);
    (pool.physicalStocks ??= {})[sourceId] = initial;
    pool.target += initial;
    return initial;
  };

  const losePhysicalStock = (resourceId: string, sourceId: string, amount: number): number => {
    const lost = withdrawPhysicalStock(resourceId, sourceId, amount);
    const pool = pools[resourceId];
    if (pool) pool.recordedLosses += lost;
    return lost;
  };

  return {
    losePhysicalStock,
    registerInitialPhysicalStock,
    fundPhysicalStock,
    withdrawPhysicalStock,
    releasePhysicalStock,
    refillCombatBuffer,
    getPhysicalStock,
  };
}

export function createEconomySimulationService(
  marketsService: EconomyMarketService,
  player: PlayerEconomyState,
  resources: readonly EconomyResourceDefinition[],
  seed = 1,
  npcs: readonly EconomyCargoHold[] = [],
  checkpoint?: CareerResourcePoolCheckpoint
): EconomySimulationService {
  const markets = marketsService.snapshot();
  const staged = checkpoint ? stageCareerResourcePools(checkpoint, resources, seed) : null;
  const pools = staged?.pools ?? initialPools(resources, markets, player, npcs);
  let lastDay = staged?.lastDay ?? -1;
  let physicalAllocationCounter = staged?.physicalAllocationCounter ?? 0;

  const allocatePhysicalResource = (resourceId: EconomyResourceId, amount: number): number => {
    const pool = pools[resourceId];
    const requested = quantity(amount);
    if (!pool || requested <= 0) return 0;

    let allocated = Math.min(requested, quantity(pool.reserve));
    pool.reserve -= allocated;

    if (allocated < requested) {
      const random = seededRandom(seed + 0x45d9f3b + physicalAllocationCounter * 104729);
      physicalAllocationCounter += 1;
      consumeToReserve(resourceId, requested - allocated, markets, pool, random);
      const fromReserve = Math.min(requested - allocated, quantity(pool.reserve));
      pool.reserve -= fromReserve;
      allocated += fromReserve;

      for (const market of markets) {
        if (market.entries[resourceId]) marketsService.recalculate(market.locationId, resourceId);
      }
    }

    return allocated;
  };
  const createMinedResource = allocatePhysicalResource;

  const physicalStocks = createPhysicalStockTransactions(pools);

  const advanceDay = (day: number): void => {
    const targetDay = Math.max(0, Math.floor(day));
    if (targetDay <= lastDay) return;

    for (let currentDay = lastDay + 1; currentDay <= targetDay; currentDay += 1) {
      const random = seededRandom(seed + currentDay * 7919);
      for (const resource of resources) {
        const pool = pools[resource.id]!;
        let desiredConsumption = 0;
        for (const market of markets) {
          const entry = market.entries[resource.id];
          if (!entry || market.produces.has(resource.id)) continue;
          const base = market.needs.has(resource.id) ? 2.2 : 0.35;
          desiredConsumption += Math.min(
            quantity(entry.stock),
            Math.max(0, Math.floor(base + random() * base))
          );
        }

        const consumed = consumeToReserve(resource.id, desiredConsumption, markets, pool, random);
        supplyDailyCombatBuffer(resource.id, pool);
        produceFromReserve(resource.id, markets, pool, random, consumed);

        for (const market of markets) {
          driftDemand(market, resource.id, random);
          marketsService.recalculate(market.locationId, resource.id);
        }

        if (resource.legality === 'illegal') {
          illegalStabilization(resource.id, markets, player, npcs, pool);
        } else {
          legalStabilization(resource.id, markets, player, npcs, pool);
        }
      }
    }

    lastDay = targetDay;
  };

  return {
    pools,
    get currentDay() {
      return lastDay;
    },
    exportState() {
      return captureCareerResourcePools(pools, seed, lastDay, physicalAllocationCounter);
    },
    getResourceTotal(resourceId) {
      const pool = pools[resourceId];
      return pool ? totalResource(resourceId, markets, player, npcs, pool) : 0;
    },
    getResourceBalance() {
      return resources.map((resource) =>
        resourceBalanceReport(resource.id, markets, player, npcs, pools[resource.id]!)
      );
    },
    allocatePhysicalResource,
    returnAllocatedResource(resourceId, amount) {
      const pool = pools[resourceId];
      if (pool) pool.reserve += quantity(amount);
    },
    ...physicalStocks,
    createMinedResource,
    advanceDay,
    advanceNextDay() {
      advanceDay(lastDay + 1);
    },
  };
}
