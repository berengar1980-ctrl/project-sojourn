import type {
  EconomyResourceDefinition,
  EconomyResourcePool,
  NpcEconomyState,
  PlayerEconomyState,
} from '../../core/economy-types';
import {
  LOGISTICS_DEPOT_IDS,
  PLAYER_DEPOT_APPLICANT,
  isLogisticsDepotId,
  npcDepotVisitActive,
} from '../../core/logistics-depot';
import type { SectorNpcState } from '../../core/npc-types';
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
  WorkerDepotDecision,
} from './npc-depot-logistics-types';
import { stageNpcDepotCheckpoint } from './npc-depot-checkpoint';
import { chooseWorkerDepotDelivery, unloadWorkerAtDepot } from './npc-depot-worker-delivery';
import { depotSlotTargets } from './npc-depot-capacity';
import { createPlayerDepotOperations } from './player-depot-operations';
import { settleDepotFreight } from './depot-freight-settlement';
import { planDepotPickup } from './depot-pickup-plan';

const BASE_SLOTS = 2;
const WITHDRAWALS = 3;
const ORDINARY_FREIGHTERS = 3;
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

function pickupInProgress(npc: NpcEconomyState, depotId: string): boolean {
  const sectorNpc = npc as Partial<SectorNpcState>;
  return (
    sectorNpc.travel?.finalTargetId === depotId ||
    npc.autonomy?.pendingDestinationId === depotId ||
    (npc.locationId === depotId && npcDepotVisitActive(npc))
  );
}

function rotate(
  state: NpcDepotCheckpoint,
  npcs: readonly NpcEconomyState[],
  day: number,
  pools: Readonly<Record<string, EconomyResourcePool>>,
  managed?: (npc: NpcEconomyState) => boolean,
  player?: PlayerEconomyState,
  depotIds: readonly string[] = LOGISTICS_DEPOT_IDS
): void {
  const active = npcs.filter(activeFreighter);
  for (let i = state.leases.length - 1; i >= 0; i--) {
    const lease = state.leases[i]!;
    if (lease.npcId === PLAYER_DEPOT_APPLICANT && player) {
      if (
        !Object.keys(lease.lots).length &&
        (lease.remaining === 0 || day - lease.lastActivityDay >= UNUSED_DAYS)
      ) {
        state.leases.splice(i, 1);
      }
      continue;
    }
    const npc = active.find((candidate) => candidate.id === lease.npcId);
    if (npc) reconcileLostCargo(lease, npc);
    const outstanding = Object.keys(lease.lots).length > 0;
    if (
      !npc ||
      (!outstanding && lease.remaining === 0) ||
      (!outstanding &&
        day - lease.lastActivityDay >= UNUSED_DAYS &&
        !pickupInProgress(npc, lease.depotId))
    ) {
      state.leases.splice(i, 1);
    }
  }
  grantLeases(state, active, day, pools, managed, player, depotIds);
}

function preferReadyApplicants(
  candidates: string[],
  active: readonly NpcEconomyState[],
  pools: Readonly<Record<string, EconomyResourcePool>>,
  depotId: string
): void {
  if (!hasStock(pools, depotId)) return;
  const readyIds = new Set(active.filter(availableForPickup).map((npc) => npc.id));
  const ready = candidates.filter((id) => readyIds.has(id));
  if (ready.length) candidates.splice(0, candidates.length, ...ready);
}

function availableForPickup(npc: NpcEconomyState): boolean {
  const sectorNpc = npc as Partial<SectorNpcState>;
  return npcCargoUsed(npc) === 0 && !sectorNpc.travel && !sectorNpc.combatMovement;
}

function assignLease(state: NpcDepotCheckpoint, depotId: string, id: string, day: number): void {
  const serial = state.serial + 1;
  Object.assign(state, { serial });
  state.lastWon[id] = serial;
  if (id === PLAYER_DEPOT_APPLICANT) delete state.playerRequest;
  state.leases.push({
    depotId,
    npcId: id,
    remaining: WITHDRAWALS,
    lastActivityDay: day,
    lots: {},
  });
}

function grantPriorityPlayer(
  state: NpcDepotCheckpoint,
  day: number,
  cap: number,
  player: PlayerEconomyState | undefined
): void {
  const depotId = state.playerRequest;
  if (!player || !depotId || state.leases.length >= cap) return;
  if (state.leases.some((lease) => lease.npcId === PLAYER_DEPOT_APPLICANT)) return;
  const occupied = state.leases.filter((lease) => lease.depotId === depotId).length;
  if (occupied >= BASE_SLOTS + (state.extraSlots?.[depotId] ?? 0)) return;
  assignLease(state, depotId, PLAYER_DEPOT_APPLICANT, day);
}

function grantLeases(
  state: NpcDepotCheckpoint,
  active: readonly NpcEconomyState[],
  day: number,
  pools: Readonly<Record<string, EconomyResourcePool>>,
  managed?: (npc: NpcEconomyState) => boolean,
  player?: PlayerEconomyState,
  depotIds: readonly string[] = LOGISTICS_DEPOT_IDS
): void {
  const targets = depotSlotTargets(pools, active, state.extraSlots ?? {}, depotIds);
  Object.assign(state, { extraSlots: targets.extra });
  const reserve =
    depotIds.length === LOGISTICS_DEPOT_IDS.length
      ? ORDINARY_FREIGHTERS
      : Math.min(ORDINARY_FREIGHTERS, Math.max(1, active.length - 1));
  const cap = Math.max(0, Math.min(8, active.length - reserve));
  grantPriorityPlayer(state, day, cap, player);
  const order = [
    ...depotIds.map((depotId) => ({ depotId, slots: BASE_SLOTS })),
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
        .map((npc) => npc.id);
      preferReadyApplicants(candidates, active, pools, depotId);
      candidates.sort();
      if (!candidates.length) break;
      // The longest-waiting applicants enter the lottery first. Equal applicants
      // are drawn deterministically, so restoring a save does not reroll a grant.
      const oldest = Math.min(...candidates.map((id) => state.lastWon[id] ?? 0));
      const waiting = candidates.filter((id) => (state.lastWon[id] ?? 0) === oldest);
      const serial = state.serial + 1;
      const random = createMulberryRandom(serial * 7919 + day * 104729);
      const winner = waiting[Math.floor(random() * waiting.length)]!;
      assignLease(state, depotId, winner, day);
    }
  }
}

function hasStock(pools: Readonly<Record<string, EconomyResourcePool>>, depotId: string): boolean {
  const source = depotStockSource(depotId);
  return Object.values(pools).some((pool) => quantity(pool.physicalStocks?.[source] ?? 0) > 0);
}

function npcPickupLots(
  npc: NpcEconomyState,
  depotId: string,
  pools: Readonly<Record<string, EconomyResourcePool>>,
  resources: readonly EconomyResourceDefinition[]
) {
  return planDepotPickup(
    pools,
    resources,
    depotId,
    cargoFreeFor(npc, npc.normalCargoCapacity ?? npc.cargoCapacity),
    npc.credits
  );
}

function collect(
  state: NpcDepotCheckpoint,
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
  const lots = npcPickupLots(npc, lease.depotId, pools, resources);
  if (!lots.length) return false;
  const source = depotStockSource(lease.depotId);
  for (const lot of lots) {
    const pool = pools[lot.resourceId]!;
    pool.physicalStocks![source]! -= lot.quantity;
    const basis = (pool.depotCostBasis ??= {});
    basis[source] = (basis[source] ?? 0) - lot.cost;
    npc.credits -= lot.cost;
    state.repaid[lease.depotId] = (state.repaid[lease.depotId] ?? 0) + lot.cost;
    npc.cargo[lot.resourceId] = lot.quantity;
    lease.lots[lot.resourceId] = { quantity: lot.quantity, cost: 0 };
  }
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
  saved?: NpcDepotCheckpoint,
  player?: PlayerEconomyState
): NpcDepotLogistics | undefined {
  const depotIds = LOGISTICS_DEPOT_IDS.filter((id) => positions[id]);
  if (!pools || !depotIds.length) {
    if (saved) throw new Error('Depot checkpoint without depot locations');
    return undefined;
  }
  const state = stageNpcDepotCheckpoint(saved, npcs, resources, Boolean(player), depotIds);
  const rotateLeases = (day: number) => rotate(state, npcs, day, pools, managed, player, depotIds);
  let onDecision: ((decision: WorkerDepotDecision) => void) | undefined;
  const playerOperations = player
    ? createPlayerDepotOperations(state, player, pools, resources, rotateLeases, depotIds)
    : undefined;
  return {
    ...(playerOperations ? { player: playerOperations } : {}),
    observeWorkerDecisions(observer) {
      onDecision = observer;
    },
    transferAtDepot(npc, day) {
      if (!npcDepotVisitActive(npc) || npc.autonomy?.depotVisit !== 'approach') return false;
      rotateLeases(day);
      const lease = state.leases.find((entry) => entry.npcId === npc.id);
      const moved =
        npc.role === 'freighter'
          ? Boolean(lease && collect(state, npc, lease, pools, resources, day))
          : unloadWorkerAtDepot(npc, { pools, resources, markets, positions });
      beginNpcAutonomyPhase(npc, 'working', 0).depotVisit = 'departing';
      return moved;
    },
    finishDepotVisit(npc) {
      if (!npcDepotVisitActive(npc) || npc.autonomy?.depotVisit !== 'departing') return false;
      beginNpcAutonomyPhase(npc, 'thinking').depotVisit = 'complete';
      return true;
    },
    deliverWorker(npc, day, quoteTravel) {
      return chooseWorkerDepotDelivery(
        npc,
        { pools, resources, markets, positions, ...(onDecision ? { onDecision } : {}) },
        day,
        quoteTravel
      );
    },
    choose(npc, day, quoteTravel) {
      if (!activeFreighter(npc)) return false;
      rotateLeases(day);
      if (npcCargoUsed(npc) > 0) return false;
      const lease = state.leases.find((entry) => entry.npcId === npc.id);
      const available = lease && npcPickupLots(npc, lease.depotId, pools, resources).length > 0;
      if (lease && lease.remaining > 0 && available) {
        if (npc.locationId === lease.depotId) {
          if (
            npc.autonomy?.depotVisit !== 'complete' &&
            collect(state, npc, lease, pools, resources, day)
          )
            return true;
        } else if (!quoteTravel || quoteTravel(npc, lease.depotId, npc.credits)) {
          lease.lastActivityDay = day;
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
      settleDepotFreight(state, npc.id, npc, resourceId, moved, gross);
    },
    exportState() {
      return structuredClone(state);
    },
  };
}
