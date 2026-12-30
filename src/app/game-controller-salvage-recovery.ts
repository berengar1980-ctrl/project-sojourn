import { shipRoleSupports } from '../core/ship-types';
import { freightServiceFor } from '../systems/operations/freight-contract-service';
import type { SalvageField } from '../core/salvage-types';
import type { AsteroidSecurityDrone } from '../systems/operations/asteroid-security-drone';
import type { NpcLocalSalvageService } from '../systems/npcs/npc-local-salvage-service';
import type { SalvageRuntimeOptions } from '../systems/salvage/salvage-local-space-types';
import type { SalvageLocalSpaceService } from '../systems/salvage/salvage-local-space-service';
import { salvageStockId } from '../systems/salvage/salvage-stock-id';
import { economyResourceById } from '../data/economy/economy-resources';
import { salvagedComponentAppraisal } from '../systems/ships/ship-component-service';
import type { SalvageSceneOptions } from './game-controller-salvage-types';

interface RecoveryContext {
  readonly service: SalvageLocalSpaceService;
  readonly npcSalvage: NpcLocalSalvageService;
  readonly drone: AsteroidSecurityDrone;
}

export function recoveryCollectors(
  options: SalvageSceneOptions,
  field: SalvageField,
  getContext: () => RecoveryContext
): Pick<SalvageRuntimeOptions, 'collect' | 'collectComponent'> {
  const recordPlayerRecovery = (wreckId: string, value: number, component = false): void => {
    const claim = options.wreckClaims.claim(field.id, wreckId, options.getCurrentDay());
    if (!claim || claim.ownerId === 'player') {
      const wreck = field.wrecks.find((w) => w.id === wreckId);
      if (wreck && shipRoleSupports(options.ship.role, 'salvage'))
        freightServiceFor(options.player)?.recordField({
          fieldId: field.sourceLocationId,
          wreck,
          component,
        });
      return;
    }
    const { service, npcSalvage, drone } = getContext();
    options.onWreckRecovery?.(
      field,
      wreckId,
      'player',
      value,
      service.getSnapshot().ship.position,
      npcSalvage.ships.find((ship) => ship.npcId === claim.ownerId)?.position,
      drone
    );
  };
  return {
    collect(resourceId, requested, capacity, originId, sourceId) {
      const accepted = options.economy.recover(resourceId, requested, capacity, originId, sourceId);
      if (accepted > 0) {
        const wreck = field.wrecks.find((entry) => salvageStockId(field, entry) === sourceId);
        if (wreck)
          recordPlayerRecovery(
            wreck.id,
            accepted * (economyResourceById(resourceId)?.basePrice ?? 1)
          );
      }
      return accepted;
    },
    collectComponent(type, componentId, sourceWreckId, cargoCapacityTons) {
      const stored = options.componentInventory.store(
        type,
        componentId,
        sourceWreckId,
        cargoCapacityTons
      );
      if (!stored) return false;
      recordPlayerRecovery(sourceWreckId, salvagedComponentAppraisal(type, componentId).sell, true);
      return true;
    },
  };
}
