import type { DepotDeliveryQuote } from '../../core/logistics-depot';
import type { PlayerTradeService } from './player-trade-service';
import type { NpcEconomyState } from '../../core/economy-types';
import type { NpcTravelQuoteFn } from '../../core/npc-travel-quote';

export interface DepotFreightLot {
  quantity: number;
  /** Unpaid legacy acquisition cost; new prepaid lots always have zero here. */
  cost: number;
}

export interface NpcDepotLease {
  readonly depotId: string;
  readonly npcId: string;
  remaining: number;
  lastActivityDay: number;
  readonly lots: Record<string, DepotFreightLot>;
}

export interface NpcDepotCheckpoint {
  readonly serial: number;
  readonly lastWon: Record<string, number>;
  readonly leases: NpcDepotLease[];
  /** Cumulative credits removed by pickups and legacy settlements. */
  readonly repaid: Record<string, number>;
  /** Legacy checkpoint field, discarded when loading. */
  readonly cash?: Record<string, number>;
  readonly extraSlots?: Record<string, number>;
  playerRequest?: string;
}

export interface PlayerDepotOperations {
  quote(depotId: string, capacity: number): DepotDeliveryQuote;
  request(depotId: string, day: number): boolean;
  execute(
    depotId: string,
    capacity: number,
    day: number,
    trade: PlayerTradeService
  ): DepotDeliveryQuote | null;
  hasOutstanding(): boolean;
}

export interface WorkerDepotDecision {
  readonly role: NpcEconomyState['role'];
  readonly marketScore: number;
  readonly depotScore: number;
  readonly outcome: 'depot' | 'market' | 'no-viable-depot';
}

export interface NpcDepotLogistics {
  observeWorkerDecisions?(observer: (decision: WorkerDepotDecision) => void): void;
  readonly player?: PlayerDepotOperations;
  transferAtDepot(npc: NpcEconomyState, day: number): boolean;
  finishDepotVisit(npc: NpcEconomyState): boolean;
  deliverWorker(npc: NpcEconomyState, day: number, quoteTravel?: NpcTravelQuoteFn): boolean;
  choose(npc: NpcEconomyState, day: number, quoteTravel?: NpcTravelQuoteFn): boolean;
  settle(npc: NpcEconomyState, resourceId: string, quantity: number, gross?: number): void;
  exportState(): NpcDepotCheckpoint;
}
