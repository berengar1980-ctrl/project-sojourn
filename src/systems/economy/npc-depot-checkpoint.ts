import {
  LOGISTICS_DEPOT_IDS,
  PLAYER_DEPOT_APPLICANT,
  isLogisticsDepotId,
} from '../../core/logistics-depot';
import type { EconomyResourceDefinition, NpcEconomyState } from '../../core/economy-types';
import type { NpcDepotCheckpoint } from './npc-depot-logistics-types';

function count(n: number): boolean {
  return Number.isSafeInteger(n) && n >= 0;
}

function validateHeader(saved: NpcDepotCheckpoint, ids: ReadonlySet<string>): void {
  if (
    !count(saved.serial) ||
    !saved.lastWon ||
    !saved.repaid ||
    !Array.isArray(saved.leases) ||
    saved.leases.length > 8 ||
    new Set(saved.leases.map((lease) => lease.npcId)).size !== saved.leases.length ||
    Object.entries(saved.lastWon).some(
      ([id, n]) => !ids.has(id) || !count(n) || n > saved.serial
    ) ||
    Object.entries(saved.cash ?? {}).some(([id, n]) => !isLogisticsDepotId(id) || !count(n)) ||
    Object.entries(saved.extraSlots ?? {}).some(
      ([id, n]) => !isLogisticsDepotId(id) || !count(n) || n > 2
    ) ||
    Object.entries(saved.repaid).some(([id, n]) => !isLogisticsDepotId(id) || !count(n))
  ) {
    throw new Error('Invalid logistics depot checkpoint');
  }
}

function validateActiveDepots(saved: NpcDepotCheckpoint, depotIds: readonly string[]): void {
  if (
    [
      ...Object.keys(saved.repaid),
      ...Object.keys(saved.extraSlots ?? {}),
      ...Object.keys(saved.cash ?? {}),
    ].some((id) => !depotIds.includes(id))
  )
    throw new Error('Unknown active logistics depot');
}

export function stageNpcDepotCheckpoint(
  saved: NpcDepotCheckpoint | undefined,
  npcs: readonly NpcEconomyState[],
  resources: readonly EconomyResourceDefinition[],
  playerAvailable = false,
  depotIds: readonly string[] = LOGISTICS_DEPOT_IDS
): NpcDepotCheckpoint {
  if (!saved) return { serial: 0, lastWon: {}, leases: [], repaid: {} };
  const ids = new Set(npcs.filter((npc) => npc.role === 'freighter').map((npc) => npc.id));
  if (playerAvailable) ids.add(PLAYER_DEPOT_APPLICANT);
  if (
    saved.playerRequest !== undefined &&
    (!playerAvailable || !depotIds.includes(saved.playerRequest))
  ) {
    throw new Error('Invalid player depot application');
  }
  const resourceIds = new Set(resources.filter((r) => r.legality === 'legal').map((r) => r.id));
  validateHeader(saved, ids);
  validateActiveDepots(saved, depotIds);
  for (const id of depotIds) {
    if (saved.leases.filter((lease) => lease.depotId === id).length > 4)
      throw new Error('Too many depot concessions');
  }
  for (const lease of saved.leases) {
    if (
      !depotIds.includes(lease.depotId) ||
      !ids.has(lease.npcId) ||
      !count(lease.remaining) ||
      lease.remaining > 3 ||
      !count(lease.lastActivityDay) ||
      !lease.lots ||
      Object.entries(lease.lots).some(
        ([id, lot]) =>
          !resourceIds.has(id) || !count(lot.quantity) || !lot.quantity || !count(lot.cost)
      )
    ) {
      throw new Error('Invalid depot concession');
    }
  }
  const checkpoint = structuredClone(saved);
  Reflect.deleteProperty(checkpoint, 'cash');
  return checkpoint;
}
