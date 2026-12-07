import type {
  EconomyResourceDefinition,
  EconomyResourcePool,
  PlayerEconomyState,
} from '../../core/economy-types';
import {
  isLogisticsDepotId,
  PLAYER_DEPOT_APPLICANT,
  type DepotDeliveryQuote,
} from '../../core/logistics-depot';
import { playerCargoFree } from '../../core/player-cargo';
import { quantity } from './npc-cargo';
import { depotStockSource } from './logistics-depot-transactions';
import { settleDepotFreight } from './depot-freight-settlement';
import { observePlayerDepotSales, type PlayerTradeService } from './player-trade-service';
import type {
  NpcDepotCheckpoint,
  NpcDepotLease,
  PlayerDepotOperations,
} from './npc-depot-logistics-types';

interface PickupLot {
  resourceId: string;
  quantity: number;
  cost: number;
}

interface PlayerDepotContext {
  state: NpcDepotCheckpoint;
  player: PlayerEconomyState;
  pools: Readonly<Record<string, EconomyResourcePool>>;
  resources: readonly EconomyResourceDefinition[];
  cash: Record<string, number>;
}

function playerLease(state: NpcDepotCheckpoint): NpcDepotLease | undefined {
  return state.leases.find((lease) => lease.npcId === PLAYER_DEPOT_APPLICANT);
}

function pickupLots(context: PlayerDepotContext, depotId: string, capacity: number): PickupLot[] {
  let free = playerCargoFree(context.player, capacity);
  const source = depotStockSource(depotId);
  const lots: PickupLot[] = [];
  for (const resource of context.resources) {
    if (free <= 0) break;
    if (resource.legality !== 'legal') continue;
    const pool = context.pools[resource.id];
    const stock = quantity(pool?.physicalStocks?.[source] ?? 0);
    const moved = Math.min(stock, free);
    if (!moved) continue;
    const basis = pool?.depotCostBasis?.[source] ?? 0;
    lots.push({
      resourceId: resource.id,
      quantity: moved,
      cost: Math.min(basis, Math.round((basis * moved) / stock)),
    });
    free -= moved;
  }
  return lots;
}

function missingLots(context: PlayerDepotContext, lease: NpcDepotLease): PickupLot[] {
  return Object.entries(lease.lots).flatMap(([resourceId, lot]) => {
    const missing = Math.max(
      0,
      lot.quantity - quantity(context.player.cargo[resourceId]?.qty ?? 0)
    );
    return missing
      ? [{ resourceId, quantity: missing, cost: Math.round((lot.cost * missing) / lot.quantity) }]
      : [];
  });
}

function requestPlayerDepot(
  context: PlayerDepotContext,
  depotId: string,
  day: number,
  rotate: (day: number) => void
): boolean {
  if (!isLogisticsDepotId(depotId) || context.state.playerRequest) return false;
  const lease = playerLease(context.state);
  if (lease && (lease.remaining > 0 || Object.keys(lease.lots).length)) return false;
  context.state.playerRequest = depotId;
  rotate(day);
  return true;
}

function quotePlayerDepot(
  context: PlayerDepotContext,
  depotId: string,
  capacity: number
): DepotDeliveryQuote {
  const source = depotStockSource(depotId);
  const stock = Object.values(context.pools).reduce(
    (sum, pool) => sum + quantity(pool.physicalStocks?.[source] ?? 0),
    0
  );
  const base = { depotId, stock, quantity: 0, payout: 0, eligible: false };
  if (!isLogisticsDepotId(depotId)) return base;
  const lease = playerLease(context.state);
  if (!lease) {
    const request = context.state.playerRequest;
    const waiting = request === depotId;
    const status = waiting ? 'BEWERBUNG LÄUFT' : 'BEWERBUNG AN ANDEREM DEPOT';
    return {
      ...base,
      action: 'register',
      eligible: !request,
      status: request ? status : 'KONZESSION BEANTRAGEN',
    };
  }
  if (lease.depotId !== depotId) return { ...base, status: 'KONZESSION AN ANDEREM DEPOT' };
  const remaining = lease.remaining;
  if (Object.keys(lease.lots).length) {
    const missing = missingLots(context, lease);
    const cost = missing.reduce((sum, lot) => sum + lot.cost, 0);
    if (missing.length) {
      return {
        ...base,
        action: 'repay',
        remaining,
        eligible: context.player.credits >= cost,
        payout: -cost,
        status: 'FEHLENDE DEPOTFRACHT ABRECHNEN',
      };
    }
    return { ...base, remaining, status: 'OFFENE DEPOTFRACHT ZUERST VERKAUFEN' };
  }
  if (remaining <= 0) {
    return { ...base, remaining, action: 'register', eligible: true, status: 'NEU BEWERBEN' };
  }
  const lots = pickupLots(context, depotId, capacity);
  const amount = lots.reduce((sum, lot) => sum + lot.quantity, 0);
  return {
    ...base,
    action: 'pickup',
    remaining,
    quantity: amount,
    cargoCost: lots.reduce((sum, lot) => sum + lot.cost, 0),
    eligible: amount > 0,
    status: amount ? 'LADUNG ÜBERNEHMEN' : 'KEINE WARE ODER KEIN FRACHTRAUM',
  };
}

function collectPlayerCargo(
  context: PlayerDepotContext,
  trade: PlayerTradeService,
  lease: NpcDepotLease,
  capacity: number,
  day: number
): void {
  const source = depotStockSource(lease.depotId);
  const lots = pickupLots(context, lease.depotId, capacity);
  for (const lot of lots) {
    const pool = context.pools[lot.resourceId]!;
    if (!trade.grantCargo(lot.resourceId, lot.quantity, Math.floor(capacity), lease.depotId)) {
      throw new Error('Depot pickup capacity changed');
    }
    pool.physicalStocks![source]! -= lot.quantity;
    const basis = (pool.depotCostBasis ??= {});
    basis[source] = (basis[source] ?? 0) - lot.cost;
    lease.lots[lot.resourceId] = { quantity: lot.quantity, cost: lot.cost };
  }
  if (lots.length) {
    lease.remaining--;
    lease.lastActivityDay = day;
  }
}

function repayMissing(context: PlayerDepotContext, lease: NpcDepotLease): void {
  for (const lot of missingLots(context, lease)) {
    settleDepotFreight(
      context.state,
      context.cash,
      PLAYER_DEPOT_APPLICANT,
      context.player,
      lot.resourceId,
      lot.quantity,
      0
    );
  }
}

export function createPlayerDepotOperations(
  state: NpcDepotCheckpoint,
  player: PlayerEconomyState,
  pools: Readonly<Record<string, EconomyResourcePool>>,
  resources: readonly EconomyResourceDefinition[],
  cash: Record<string, number>,
  rotate: (day: number) => void
): PlayerDepotOperations {
  const context = { state, player, pools, resources, cash };
  observePlayerDepotSales(player, (id, moved, gross) =>
    settleDepotFreight(state, cash, PLAYER_DEPOT_APPLICANT, player, id, moved, gross)
  );
  return {
    quote: (id, capacity) => quotePlayerDepot(context, id, capacity),
    request: (id, day) => requestPlayerDepot(context, id, day, rotate),
    hasOutstanding: () => Boolean(Object.keys(playerLease(state)?.lots ?? {}).length),
    execute(id, capacity, day, trade) {
      if (trade.player !== player) return null;
      const initial = quotePlayerDepot(context, id, capacity);
      if (initial.action === 'register') {
        return requestPlayerDepot(context, id, day, rotate) ? initial : null;
      }
      rotate(day);
      const quote = quotePlayerDepot(context, id, capacity);
      if (!quote.eligible || quote.action === 'register') return null;
      const lease = playerLease(state);
      if (!lease || lease.depotId !== id) return null;
      if (quote.action === 'pickup') collectPlayerCargo(context, trade, lease, capacity, day);
      else if (quote.action === 'repay') repayMissing(context, lease);
      return quote;
    },
  };
}
