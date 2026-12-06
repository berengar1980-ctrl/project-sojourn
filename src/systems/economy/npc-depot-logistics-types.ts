import type { NpcEconomyState } from '../../core/economy-types';
import type { DepotWallet } from './logistics-depot-transactions';
import type { NpcTravelQuoteFn } from '../../core/npc-travel-quote';

export interface DepotFreightLot {
  quantity: number;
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
  readonly repaid: Record<string, number>;
  readonly cash?: Record<string, number>;
  readonly extraSlots?: Record<string, number>;
}

export interface NpcDepotLogistics extends DepotWallet {
  deliverWorker(npc: NpcEconomyState, day: number, quoteTravel?: NpcTravelQuoteFn): boolean;
  choose(npc: NpcEconomyState, day: number, quoteTravel?: NpcTravelQuoteFn): boolean;
  settle(npc: NpcEconomyState, resourceId: string, quantity: number, gross?: number): void;
  exportState(): NpcDepotCheckpoint;
}
