import type { NpcEconomyState } from '../../core/economy-types';
import type { NpcTravelQuoteFn } from './npc-operating-decisions';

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
}

export interface NpcDepotLogistics {
  choose(npc: NpcEconomyState, day: number, quoteTravel?: NpcTravelQuoteFn): boolean;
  settle(npc: NpcEconomyState, resourceId: string, quantity: number): void;
  exportState(): NpcDepotCheckpoint;
}
