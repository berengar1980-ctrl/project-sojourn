import type { EconomyResourcePool, NpcEconomyState } from '../../core/economy-types';
import { LOGISTICS_DEPOT_IDS } from '../../core/logistics-depot';
import { depotStockSource } from './logistics-depot-transactions';

export function depotSlotTargets(
  pools: Readonly<Record<string, EconomyResourcePool>>,
  freighters: readonly NpcEconomyState[],
  previous: Readonly<Record<string, number>>,
  depotIds: readonly string[] = LOGISTICS_DEPOT_IDS
): { extra: Record<string, number>; order: string[] } {
  const capacity = freighters.length
    ? freighters.reduce((sum, npc) => sum + (npc.normalCargoCapacity ?? npc.cargoCapacity), 0) /
      freighters.length
    : 1;
  const loads = depotIds
    .map((id) => {
      const source = depotStockSource(id);
      const stock = Object.values(pools).reduce(
        (sum, pool) => sum + (pool.physicalStocks?.[source] ?? 0),
        0
      );
      // Relative to one collection round by two average freighters.
      return { id, ratio: stock / Math.max(1, 2 * capacity) };
    })
    .sort((a, b) => b.ratio - a.ratio || a.id.localeCompare(b.id));
  const extra: Record<string, number> = {};
  let remaining = 2;
  for (const { id, ratio } of loads) {
    const old = previous[id] ?? 0;
    const demand =
      ratio >= 4 || (old >= 2 && ratio >= 3) ? 2 : ratio >= 2 || (old >= 1 && ratio >= 1.5) ? 1 : 0;
    extra[id] = Math.min(demand, remaining);
    remaining -= extra[id]!;
  }
  return { extra, order: loads.map(({ id }) => id) };
}
