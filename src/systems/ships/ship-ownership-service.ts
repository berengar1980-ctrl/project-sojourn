import type { ShipDefinition } from '../../core/ship-types';
import type { CrewRosterService } from '../crew/crew-roster-service';
import { crewCapacity } from '../crew/crew-performance';
import type { PlayerTradeService } from '../economy/player-trade-service';
import { playerCargoUsed } from '../economy/player-trade-service';
import { canShipCarryResource } from './ship-cargo-policy';
import type { ShipLoadoutService } from './ship-loadout-service';
import { getPlayerShipDefinition, getShipDefinition } from './ship-registry';
import { resolveShipRuntimeSetup } from './ship-runtime';

export interface ShipOwnershipSnapshot {
  readonly ownedShipIds: readonly string[];
}

export interface ShipOwnershipService {
  owns(shipId: string): boolean;
  purchase(shipId: string): number | null;
  snapshot(): ShipOwnershipSnapshot;
}

/** Price is derived only from the canonical hull definition, never from UI data. */
export function shipPurchasePrice(ship: ShipDefinition): number {
  const price = Math.round(ship.nominalLengthMeters * 12000);
  return Number.isSafeInteger(price) && price > 0 ? price : 0;
}

/** One in-memory authority for purchased hulls. The developer ship switcher is separate. */
export function createShipOwnershipService(
  starterShipId: string,
  wallet: Pick<PlayerTradeService, 'takeCredits'>,
  restoredOwnedShipIds?: readonly string[]
): ShipOwnershipService {
  const owned = new Set<string>(restoredOwnedShipIds ?? [starterShipId]);
  return {
    owns(shipId) {
      return owned.has(shipId);
    },
    purchase(shipId) {
      const ship = getPlayerShipDefinition(shipId);
      if (!ship || owned.has(shipId)) return null;
      const price = shipPurchasePrice(ship);
      if (price === 0 || !wallet.takeCredits(price)) return null;
      owned.add(shipId);
      return price;
    },
    snapshot() {
      return { ownedShipIds: [...owned].sort() };
    },
  };
}

type HullAccessBlock = 'not-owned' | 'crew-overflow';
type HullCargoBlock = 'cargo-overflow' | 'cargo-incompatible';
export type ShipActivationBlock = HullAccessBlock | HullCargoBlock | null;

/** Read-only preflight: rejects impossible transfers without touching credits or cargo. */
export function shipActivationBlock(
  next: ShipDefinition,
  ownership: ShipOwnershipService,
  trade: PlayerTradeService,
  crew: CrewRosterService,
  loadouts: ShipLoadoutService,
  current?: ShipDefinition
): ShipActivationBlock {
  if (!ownership.owns(next.id)) return 'not-owned';
  const installed = loadouts.preview(next);
  const capacity = resolveShipRuntimeSetup(next, {
    ...(crew.previewRuntimeOptions?.(next, current) ?? {}),
    installed,
  }).cargoCapacityTons;
  if (playerCargoUsed(trade.player) > capacity) return 'cargo-overflow';
  for (const [resourceId, lot] of Object.entries(trade.player.cargo)) {
    if (lot.qty > 0 && !canShipCarryResource(next, resourceId)) {
      return 'cargo-incompatible';
    }
  }
  if (crew.list().length > crewCapacity(next)) return 'crew-overflow';
  return null;
}

/** Stage ownership without charging again for previously purchased hulls. */
export function stageCareerShipOwnership(
  checkpoint: ShipOwnershipSnapshot,
  starterShipId: string,
  wallet: Pick<PlayerTradeService, 'takeCredits'>
): ShipOwnershipService {
  if (
    !checkpoint ||
    !Array.isArray(checkpoint.ownedShipIds) ||
    !getShipDefinition(starterShipId) ||
    checkpoint.ownedShipIds.length === 0
  ) {
    throw new Error('Invalid career ship ownership checkpoint');
  }
  const ids = checkpoint.ownedShipIds;
  if (
    !ids.every((id) => typeof id === 'string' && !!getShipDefinition(id)) ||
    new Set(ids).size !== ids.length ||
    !ids.includes(starterShipId)
  ) {
    throw new Error('Invalid career owned hulls');
  }
  return createShipOwnershipService(starterShipId, wallet, [...ids]);
}
