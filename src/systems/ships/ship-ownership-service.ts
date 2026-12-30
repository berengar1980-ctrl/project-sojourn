import {
  isShipUpgradeStage,
  shipUpgradeStage,
  shipWithUpgradeStage,
  SHIP_UPGRADE_RULES,
} from '../../data/ships/ship-upgrade-rules';
import { validShipSlotChange } from './ship-loadout-service';
import type { ShipDefinition, ShipUpgradeStage, ShipComponentType } from '../../core/ship-types';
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
  readonly upgrades?: Readonly<Record<string, OwnedShipUpgrade>>;
}

export interface OwnedShipUpgrade {
  readonly stage: ShipUpgradeStage;
  readonly designId?: string;
}

export interface ShipOwnershipService {
  owns(shipId: string): boolean;
  resolve(shipId: string): ShipDefinition | null;
  upgrade(shipId: string): number | null;
  changeDesign(shipId: string, designId: string, loadouts: ShipLoadoutService): boolean;
  purchase(shipId: string): number | null;
  snapshot(): ShipOwnershipSnapshot;
}

/** Price is derived only from the canonical hull definition, never from UI data. */
export function shipPurchasePrice(ship: ShipDefinition): number {
  const price = Math.round(ship.nominalLengthMeters * 12000);
  return Number.isSafeInteger(price) && price > 0 ? price : 0;
}

export function shipUpgradePrice(ship: ShipDefinition): number | null {
  const stage = shipUpgradeStage(ship);
  return stage === 3 || ship.role === 'allrounder'
    ? null
    : shipPurchasePrice(ship) * SHIP_UPGRADE_RULES[stage === 1 ? 2 : 3].cost;
}

function applyOwnedUpgrade(ship: ShipDefinition, upgrade?: OwnedShipUpgrade): ShipDefinition {
  if (!upgrade) return ship;
  const design = upgrade.designId ? getPlayerShipDefinition(upgrade.designId) : null;
  return {
    ...shipWithUpgradeStage(ship, upgrade.stage),
    ...(design && { designId: design.id, sprite: design.sprite }),
  };
}

function designFits(ship: ShipDefinition, loadouts: ShipLoadoutService): boolean {
  return Object.entries(loadouts.preview(ship)).every(([type, ids]) =>
    ids.every((id, index) => !id || validShipSlotChange(ship, type as ShipComponentType, index, id))
  );
}

/** One in-memory authority for purchased hulls. The developer ship switcher is separate. */
export function createShipOwnershipService(
  starterShipId: string,
  wallet: Pick<PlayerTradeService, 'takeCredits'>,
  restoredOwnedShipIds?: readonly string[],
  restoredUpgrades: Readonly<Record<string, OwnedShipUpgrade>> = {}
): ShipOwnershipService {
  const owned = new Set<string>(restoredOwnedShipIds ?? [starterShipId]);
  const upgrades = new Map(
    Object.entries(restoredUpgrades).map(([id, upgrade]) => [id, { ...upgrade }])
  );
  function resolve(id: string): ShipDefinition | null {
    const ship = getShipDefinition(id);
    return ship && owned.has(id) ? applyOwnedUpgrade(ship, upgrades.get(id)) : null;
  }
  return {
    resolve,
    upgrade(shipId) {
      const ship = resolve(shipId);
      if (!ship || ship.gameplayOverrides?.maxComponentTier !== undefined) return null;
      const price = shipUpgradePrice(ship);
      if (price === null || !wallet.takeCredits(price)) return null;
      const stage = shipUpgradeStage(ship);
      upgrades.set(shipId, { ...upgrades.get(shipId), stage: stage === 1 ? 2 : 3 });
      return price;
    },
    changeDesign(shipId, designId, loadouts) {
      const ship = resolve(shipId);
      const design = getPlayerShipDefinition(designId);
      if (
        !ship ||
        !design ||
        ship.role !== design.role ||
        ship.nominalLengthMeters !== design.nominalLengthMeters
      )
        return false;
      const upgrade = { stage: shipUpgradeStage(ship), designId };
      const next = applyOwnedUpgrade(getShipDefinition(shipId)!, upgrade);
      if (!designFits(next, loadouts)) return false;
      upgrades.set(shipId, upgrade);
      return true;
    },
    owns(shipId) {
      return owned.has(shipId);
    },
    purchase(shipId) {
      const ship = getPlayerShipDefinition(shipId);
      if (!ship || ship.role === 'allrounder' || owned.has(shipId)) return null;
      const price = shipPurchasePrice(ship);
      if (price === 0 || !wallet.takeCredits(price)) return null;
      owned.add(shipId);
      return price;
    },
    snapshot() {
      return {
        ownedShipIds: [...owned].sort(),
        ...(upgrades.size
          ? {
              upgrades: Object.fromEntries(
                [...upgrades].map(([id, upgrade]) => [id, { ...upgrade }])
              ),
            }
          : {}),
      };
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

function validOwnedDesign(base: ShipDefinition, designId: string | undefined): boolean {
  if (designId === undefined) return true;
  const design = getPlayerShipDefinition(designId);
  return Boolean(
    design && design.role === base.role && design.nominalLengthMeters === base.nominalLengthMeters
  );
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
  const upgrades = checkpoint.upgrades ?? {};
  for (const [id, upgrade] of Object.entries(upgrades)) {
    const base = getShipDefinition(id);
    if (
      !ids.includes(id) ||
      !base ||
      !upgrade ||
      !isShipUpgradeStage(upgrade.stage) ||
      upgrade.stage !== shipUpgradeStage(shipWithUpgradeStage(base, upgrade.stage)) ||
      !validOwnedDesign(base, upgrade.designId)
    )
      throw new Error('Invalid owned ship upgrade');
  }
  return createShipOwnershipService(starterShipId, wallet, [...ids], upgrades);
}
