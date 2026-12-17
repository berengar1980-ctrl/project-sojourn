import type { PlayerEconomyState } from '../../core/economy-types';
import { stageCareerShipComponentInventory } from './ship-component-inventory-service';
import type { ShipComponentInventoryService } from './ship-component-inventory-service';
import { stageCareerShipLoadouts } from './ship-loadout-service';
import type { ShipLoadoutService } from './ship-loadout-service';
import { stageCareerShipOwnership } from './ship-ownership-service';
import type { ShipOwnershipService } from './ship-ownership-service';
import { stageCareerShipyardResearch } from './shipyard-research-service';
import type { ShipyardResearchService } from './shipyard-research-service';
import { getShipComponent } from './ship-component-service';
import type { ShipComponentType, ShipUpgradeStage } from '../../core/ship-types';
import type { OwnedShipUpgrade } from './ship-ownership-service';

// Pure in-memory boundary for a future save format. No storage, loading, or migrations.
export interface ShipProgressionSnapshot {
  readonly activeShipId: string;
  readonly ownedShipIds: readonly string[];
  readonly upgrades?: Readonly<Record<string, OwnedShipUpgrade>>;
  readonly loadouts: ReturnType<ShipLoadoutService['snapshot']>;
  readonly inventory: ReturnType<ShipComponentInventoryService['snapshot']>;
  readonly discoveredBonuses: ReturnType<ShipyardResearchService['snapshot']>;
}

export function createShipProgressionSnapshot(
  activeShipId: string,
  ownership: ShipOwnershipService,
  loadouts: ShipLoadoutService,
  inventory: ShipComponentInventoryService,
  research: ShipyardResearchService
): ShipProgressionSnapshot {
  return {
    activeShipId,
    ...ownership.snapshot(),
    upgrades: ownership.snapshot().upgrades ?? {},
    loadouts: loadouts.snapshot(),
    inventory: inventory.snapshot(),
    discoveredBonuses: research.snapshot(),
  };
}

export interface StagedCareerShipProgression {
  readonly activeShipId: string;
  readonly ownership: ShipOwnershipService;
  readonly loadouts: ShipLoadoutService;
  readonly inventory: ShipComponentInventoryService;
  readonly research: ShipyardResearchService;
}

function legacyUpgrades(
  loadouts: ShipProgressionSnapshot['loadouts']
): Record<string, OwnedShipUpgrade> {
  const upgrades: Record<string, OwnedShipUpgrade> = {};
  for (const [id, installed] of Object.entries(loadouts)) {
    let stage: ShipUpgradeStage = 1;
    for (const [type, ids] of Object.entries(installed)) {
      for (const [index, componentId] of ids.entries()) {
        if (!componentId || (type === 'hull' && componentId === 'hull1')) continue;
        const tier = getShipComponent(type as ShipComponentType, componentId)?.tier ?? 1;
        const minimum =
          type === 'armor' ? 3 : type === 'hull' ? 2 : type === 'mine' ? index + 1 : 1;
        stage = Math.max(stage, Math.ceil(tier / 3), Math.min(3, minimum)) as ShipUpgradeStage;
      }
    }
    if (stage > 1) upgrades[id] = { stage };
  }
  return upgrades;
}

/** Stage all progression authorities together; the caller must not install a partial result. */
export function stageCareerShipProgression(
  snapshot: ShipProgressionSnapshot,
  starterShipId: string,
  player: PlayerEconomyState,
  wallet: Parameters<typeof stageCareerShipOwnership>[2]
): StagedCareerShipProgression {
  if (!snapshot || typeof snapshot.activeShipId !== 'string') {
    throw new Error('Invalid active ship checkpoint');
  }
  const ownership = stageCareerShipOwnership(
    {
      ownedShipIds: snapshot.ownedShipIds,
      upgrades: snapshot.upgrades ?? legacyUpgrades(snapshot.loadouts),
    },
    starterShipId,
    wallet
  );
  if (!ownership.owns(snapshot.activeShipId)) {
    throw new Error('Active ship must be owned');
  }
  const loadouts = stageCareerShipLoadouts(
    snapshot.loadouts,
    snapshot.ownedShipIds,
    ownership.resolve
  );
  const inventory = stageCareerShipComponentInventory(snapshot.inventory, player);
  const research = stageCareerShipyardResearch(snapshot.discoveredBonuses);
  return { activeShipId: snapshot.activeShipId, ownership, loadouts, inventory, research };
}
