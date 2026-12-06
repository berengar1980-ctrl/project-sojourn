import type {
  EconomyResourceDefinition,
  EconomyResourcePool,
  NpcEconomyState,
} from '../../core/economy-types';
import { LOGISTICS_DEPOT_IDS, isLogisticsDepotId } from '../../core/logistics-depot';
import { createMulberryRandom } from '../../core/seeded-random';
import { scheduleNpcTravel, beginNpcAutonomyPhase } from '../npcs/npc-autonomy';
import type { EconomyMarketService } from './market-service';
import { npcCargoUsed, cargoFreeFor, quantity } from './npc-cargo';
import { depotStockSource } from './logistics-depot-transactions';
import type { EconomyPoint } from './npc-economy-types';
import type { NpcTravelQuoteFn } from './npc-operating-decisions';
import type {
  NpcDepotCheckpoint,
  NpcDepotLease,
  NpcDepotLogistics,
} from './npc-depot-logistics-types';
import { stageNpcDepotCheckpoint } from './npc-depot-checkpoint';
import { chooseWorkerDepotDelivery } from './npc-depot-worker-delivery';
import { depotSlotTargets } from './npc-depot-capacity';

const BASE_SLOTS = 2;
const WITHDRAWALS = 3;
const ORDINARY_FREIGHTERS = 3;
const INITIAL_DEPOT_CASH = 1000000;
const UNUSED_DAYS = 7;

function activeFreighter(npc: NpcEconomyState): boolean {
  return (
    npc.role === 'freighter' &&
    !('pirate' in npc && npc.pirate) &&
    !('retiredUntilDay' in npc && npc.retiredUntilDay !== undefined)
  );
}

function reconcileLostCargo(lease: NpcDepotLease, npc: NpcEconomyState): void {
  for (const [id, lot] of Object.entries(lease.lots)) {
    const remaining = Math.min(lot.quantity, quantity(npc.cargo[id] ?? 0));
    if (!remaining) delete lease.lots[id];
    else if (remaining < lot.quantity) {
      lot.cost = Math.round((lot.cost * remaining) / lot.quantity);
      lot.quantity = remaining;
    }
  }
}

function rotate(
  state: NpcDepotCheckpoint,
  npcs: readonly NpcEconomyState[],
  day: number,
  pools: Readonly<Record<string, EconomyResourcePool>>,
  managed?: (npc: NpcEconomyState) => boolean
): void {
  const active = npcs.filter(activeFreighter);
  for (let i = state.leases.length - 1; i >= 0; i--) {
    const lease = state.leases[i]!;
    const npc = active.find((candidate) => candidate.id === lease.npcId);
    if (npc) reconcileLostCargo(lease, npc);
    const outstanding = Object.keys(lease.lots).length > 0;
    if (
      !npc ||
      (!outstanding && lease.remaining === 0 && npcCargoUsed(npc) === 0) ||
      (!outstanding && day - lease.lastActivityDay >= UNUSED_DAYS)
    ) {
      state.leases.splice(i, 1);
    }
  }
  const targets = depotSlotTargets(pools, active, state.extraSlots ?? {});
  Object.assign(state, { extraSlots: targets.extra });
  const cap = Math.max(0, Math.min(8, active.length - ORDINARY_FREIGHTERS));
  const order = [
    ...LOGISTICS_DEPOT_IDS.map((depotId) => ({ depotId, slots: BASE_SLOTS })),
    ...targets.order.map((depotId) => ({
      depotId,
      slots: BASE_SLOTS + (targets.extra[depotId] ?? 0),
    })),
  ];
  for (const { depotId, slots } of order) {
    while (
      state.leases.length < cap &&
      state.leases.filter((lease) => lease.depotId === depotId).length < slots
    ) {
      const candidates = active
        .filter((npc) => !managed?.(npc) && !state.leases.some((lease) => lease.npcId === npc.id))
        .sort((a, b) => a.id.localeCompare(b.id));
      if (!candidates.length) break;
      // The longest-waiting applicants enter the lottery first. Equal applicants
      // are drawn deterministically, so restoring a save does not reroll a grant.
      const oldest = Math.min(...candidates.map((npc) => state.lastWon[npc.id] ?? 0));
      const waiting = candidates.filter((npc) => (state.lastWon[npc.id] ?? 0) === oldest);
      const serial = state.serial + 1;
      const random = createMulberryRandom(serial * 7919 + day * 104729);
      const winner = waiting[Math.floor(random() * waiting.length)]!;
      Object.assign(state, { serial });
      state.lastWon[winner.id] = serial;
      state.leases.push({
        depotId,
        npcId: winner.id,
        remaining: WITHDRAWALS,
        lastActivityDay: day,
        lots: {},
      });
    }
  }
}

function hasStock(pools: Readonly<Record<string, EconomyResourcePool>>, depotId: string): boolean {
  const source = depotStockSource(depotId);
  return Object.values(pools).some((pool) => quantity(pool.physicalStocks?.[source] ?? 0) > 0);
}

function collect(
  npc: NpcEconomyState,
  lease: NpcDepotLease,
  pools: Readonly<Record<string, EconomyResourcePool>>,
  resources: readonly EconomyResourceDefinition[],
  day: number
): boolean {
  if (
    npc.locationId !== lease.depotId ||
    lease.remaining <= 0 ||
    Object.keys(lease.lots).length ||
    npcCargoUsed(npc) > 0
  ) {
    return false;
  }
  let free = cargoFreeFor(npc, npc.normalCargoCapacity ?? npc.cargoCapacity);
  const source = depotStockSource(lease.depotId);
  for (const resource of resources) {
    if (free <= 0) break;
    if (resource.legality !== 'legal') continue;
    const pool = pools[resource.id];
    const stocks = pool?.physicalStocks;
    if (!pool || !stocks) continue;
    const available = quantity(stocks[source] ?? 0);
    const moved = Math.min(free, available);
    if (!moved) continue;
    const basis = (pool.depotCostBasis ??= {});
    const cost = Math.min(
      basis[source] ?? 0,
      Math.round(((basis[source] ?? 0) * moved) / available)
    );
    stocks[source] = available - moved;
    basis[source] = (basis[source] ?? 0) - cost;
    npc.cargo[resource.id] = moved;
    lease.lots[resource.id] = { quantity: moved, cost };
    free -= moved;
  }
  if (!Object.keys(lease.lots).length) return false;
  lease.remaining--;
  lease.lastActivityDay = day;
  beginNpcAutonomyPhase(npc, 'resting');
  return true;
}

function returnToMarket(
  npc: NpcEconomyState,
  markets: EconomyMarketService,
  positions: Readonly<Record<string, EconomyPoint>>,
  quoteTravel?: NpcTravelQuoteFn
): boolean {
  const origin = positions[npc.locationId];
  const choices = markets.snapshot().flatMap((market) => {
    const position = positions[market.locationId];
    if (!position || !origin) return [];
    const quote = quoteTravel?.(npc, market.locationId, npc.credits);
    if (quoteTravel && !quote) return [];
    const distance = quote?.distance ?? Math.hypot(position.x - origin.x, position.y - origin.y);
    return [{ id: market.locationId, distance }];
  });
  choices.sort((a, b) => a.distance - b.distance || a.id.localeCompare(b.id));
  const destination = choices[0];
  if (!destination) return false;
  scheduleNpcTravel(npc, destination.id, 'Depot · Rückkehr zum Handel');
  return true;
}

export function createNpcDepotLogistics(
  pools: Readonly<Record<string, EconomyResourcePool>> | undefined,
  npcs: readonly NpcEconomyState[],
  resources: readonly EconomyResourceDefinition[],
  markets: EconomyMarketService,
  positions: Readonly<Record<string, EconomyPoint>>,
  managed?: (npc: NpcEconomyState) => boolean,
  saved?: NpcDepotCheckpoint
): NpcDepotLogistics | undefined {
  if (!pools || !LOGISTICS_DEPOT_IDS.every((id) => positions[id])) {
    if (saved) throw new Error('Depot checkpoint without depot locations');
    return undefined;
  }
  const state = stageNpcDepotCheckpoint(saved, npcs, resources);
  const cash =
    state.cash ??
    Object.fromEntries(
      LOGISTICS_DEPOT_IDS.map((id) => [id, INITIAL_DEPOT_CASH + (state.repaid[id] ?? 0)])
    );
  Object.assign(state, { cash });
  const wallet = {
    funds: (id: string) => cash[id] ?? 0,
    debit(id: string, amount: number): boolean {
      if (!isLogisticsDepotId(id) || !Number.isSafeInteger(amount) || amount <= 0) return false;
      if ((cash[id] ?? 0) < amount) return false;
      cash[id]! -= amount;
      return true;
    },
  };
  return {
    ...wallet,
    deliverWorker(npc, day, quoteTravel) {
      return chooseWorkerDepotDelivery(
        npc,
        { pools, resources, markets, wallet, positions },
        day,
        quoteTravel
      );
    },
    choose(npc, day, quoteTravel) {
      if (!activeFreighter(npc)) return false;
      rotate(state, npcs, day, pools, managed);
      if (npcCargoUsed(npc) > 0) return false;
      const lease = state.leases.find((entry) => entry.npcId === npc.id);
      if (lease && lease.remaining > 0 && hasStock(pools, lease.depotId)) {
        if (npc.locationId === lease.depotId) {
          if (collect(npc, lease, pools, resources, day)) return true;
        } else if (!quoteTravel || quoteTravel(npc, lease.depotId, npc.credits)) {
          scheduleNpcTravel(npc, lease.depotId, 'Depot · Warenabholung');
          return true;
        }
      }
      // An empty depot must not strand a ship in a location without a market.
      return isLogisticsDepotId(npc.locationId)
        ? returnToMarket(npc, markets, positions, quoteTravel)
        : false;
    },
    settle(npc, resourceId, moved, gross = 0) {
      const lease = state.leases.find((entry) => entry.npcId === npc.id);
      const lot = lease?.lots[resourceId];
      if (!lease || !lot) return;
      const sold = Math.min(lot.quantity, quantity(moved));
      if (!sold) return;
      const cost = Math.min(lot.cost, Math.round((lot.cost * sold) / lot.quantity));
      // Wholesale premium applies only to actual consigned units, not extra cargo.
      const bonus = Math.max(0, Math.round((gross * sold * 0.05) / moved));
      npc.credits += bonus;
      const payment = Math.min(quantity(npc.credits), cost);
      npc.credits -= payment;
      state.repaid[lease.depotId] = (state.repaid[lease.depotId] ?? 0) + payment;
      cash[lease.depotId] = (cash[lease.depotId] ?? 0) + payment;
      lot.cost -= cost;
      lot.quantity -= sold;
      if (!lot.quantity) delete lease.lots[resourceId];
    },
    exportState() {
      return structuredClone(state);
    },
  };
}
