import { quantity } from './npc-cargo';
import type { NpcDepotCheckpoint } from './npc-depot-logistics-types';

/** Awards the sale bonus; only legacy unpaid cargo needs a deferred payment. */
export function settleDepotFreight(
  state: NpcDepotCheckpoint,
  holderId: string,
  holder: { credits: number },
  resourceId: string,
  moved: number,
  gross: number
): number {
  const lease = state.leases.find((entry) => entry.npcId === holderId);
  const lot = lease?.lots[resourceId];
  if (!lease || !lot) return 0;
  const sold = Math.min(lot.quantity, quantity(moved));
  if (!sold) return 0;
  const cost = Math.min(lot.cost, Math.round((lot.cost * sold) / lot.quantity));
  const bonus = Math.max(0, Math.round((gross * sold * 0.05) / moved));
  holder.credits += bonus;
  const payment = Math.min(quantity(holder.credits), cost);
  holder.credits -= payment;
  state.repaid[lease.depotId] = (state.repaid[lease.depotId] ?? 0) + payment;
  lot.cost -= cost;
  lot.quantity -= sold;
  if (!lot.quantity) delete lease.lots[resourceId];
  return bonus - payment;
}
