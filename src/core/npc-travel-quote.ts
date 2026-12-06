import type { NpcEconomyState } from './economy-types';

/** Estimated cash requirements and fuel cost for a real, affordable physical voyage. */
export interface NpcTravelOperatingQuote {
  readonly distance: number;
  readonly refuelCost: number;
  /** Certified direct flight using only fuel already aboard; valid for any nonnegative budget. */
  readonly budgetIndependent?: true;
  /** Economic cost of consumed fuel, including fuel already aboard. */
  readonly fuelExpense: number;
}

export type NpcTravelQuoteFn = (
  npc: NpcEconomyState,
  destinationId: string,
  availableCredits: number
) => NpcTravelOperatingQuote | null;
