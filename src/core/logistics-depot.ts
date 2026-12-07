import type { NpcEconomyState } from './economy-types';

export const LOGISTICS_DEPOT_IDS = [
  'logistics-depot-alpha',
  'logistics-depot-beta',
  'logistics-depot-gamma',
] as const;

export function isLogisticsDepotId(id: string | null | undefined): boolean {
  return LOGISTICS_DEPOT_IDS.some((candidate) => candidate === id);
}

/** Minor axis relative to the depot's existing maximum shield/navigation radius. */
export const DEPOT_SHIELD_MINOR_RATIO = 0.72;
export const DEPOT_TRANSFER_SECONDS = 3;

export interface DepotTransferProgress {
  readonly depotId: string;
  readonly pickup: boolean;
  readonly progress: number;
}

export const PLAYER_DEPOT_APPLICANT = 'player:logistics';

export interface DepotDeliveryQuote {
  readonly depotId: string;
  readonly quantity: number;
  readonly payout: number;
  readonly stock: number;
  /** Acquisition cost owed only when the concession cargo is sold. */
  readonly cargoCost?: number;
  readonly eligible: boolean;
  readonly action?: 'register' | 'pickup' | 'repay';
  readonly remaining?: number;
  readonly status?: string;
}

export function depotTransferReady(
  ship: { readonly position: { readonly x: number; readonly y: number }; readonly speed: number },
  depot: { readonly position: { readonly x: number; readonly y: number }; readonly radius: number }
): boolean {
  return (
    Math.abs(ship.speed) <= 5 &&
    Math.hypot(ship.position.x - depot.position.x, ship.position.y - depot.position.y) <=
      depot.radius + 125
  );
}

export function npcDepotVisitor(npc: NpcEconomyState): boolean {
  return (
    isLogisticsDepotId(npc.locationId) &&
    ['miner', 'salvager', 'patrol', 'freighter'].includes(npc.role) &&
    !('pirate' in npc && npc.pirate) &&
    !npc.id.startsWith('security-drone:')
  );
}

export function npcDepotVisitActive(npc: NpcEconomyState): boolean {
  return (
    npcDepotVisitor(npc) &&
    (npc.autonomy?.depotVisit === 'approach' || npc.autonomy?.depotVisit === 'departing')
  );
}
