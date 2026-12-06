export const LOGISTICS_DEPOT_IDS = [
  'logistics-depot-alpha',
  'logistics-depot-beta',
  'logistics-depot-gamma',
] as const;

export function isLogisticsDepotId(id: string | null | undefined): boolean {
  return LOGISTICS_DEPOT_IDS.some((candidate) => candidate === id);
}
