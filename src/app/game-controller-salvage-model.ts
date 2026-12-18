import { withFieldInsignias } from './field-insignia-views';
import { isLogisticsDepotId } from '../core/logistics-depot';
import { stationedDroneContact } from './game-controller-field-drone-contact';
import { createSalvageSpaceViewModel } from '../features/salvage/salvage-space-view-model';
import { salvageNpcShips, salvagePirateShips } from './game-controller-salvage-npc-view';
import { depotTransferPresentation } from './game-controller-depot-actions';
import { wreckClaimOwners } from './game-controller-salvage-claims';
import type { SalvageSceneRuntime as SceneBase } from './game-controller-salvage-types';
import type { PodRecoveryScene } from './pod-recovery-scene';
export type SalvageSceneRuntime = SceneBase & { readonly rescue?: PodRecoveryScene };
export function salvageSceneModel(context: SalvageSceneRuntime) {
  const { options, service, npcSalvage, state } = context;
  const rescue = context.rescue?.presentation();
  const escaped = options.escapedFieldShipIds?.();
  const droneContacts = stationedDroneContact(
    context.field.sourceLocationId,
    context.drone,
    options.sectorNpcs
  );
  const model = createSalvageSpaceViewModel(
    service.getSnapshot(),
    options.ship,
    options.player,
    options.componentInventory.list(),
    options.location.name +
      (isLogisticsDepotId(options.location.id) ? ' // Logistik' : ' // Bergung'),
    [
      ...(rescue?.ships ?? []),
      ...salvageNpcShips(npcSalvage),
      ...salvagePirateShips(context.pirates, options.sectorNpcs),
      ...droneContacts.map((contact) => ({
        ...contact,
        targetWreckId: null,
        salvageActive: false,
      })),
    ].filter((ship) => !escaped?.has(ship.id)),
    state.selectedNpcId,
    options.getCombat?.() ?? null,
    state.activeSectorEvent,
    state.distressTow,
    state.distressRamming,
    state.distressRepairing
  );
  return {
    ...model,
    npcShips: withFieldInsignias(model.npcShips, options.sectorNpcs),
    ...depotTransferPresentation(service),
    ...(options.depotTrade
      ? { depotDelivery: options.depotTrade.quote(model.cargoCapacityTons) }
      : {}),
    fleet: model.combat ? (options.getFleet?.() ?? null) : null,
    securityDrone: context.drone.snapshot(),
    ...(context.rescue ? { rescue: context.rescue.snapshot() } : {}),
    npcCombats:
      rescue?.duels ??
      (options.getNpcCombats?.() ?? []).filter((duel) =>
        [duel.attacker.id, duel.defender.id].every((id) =>
          options.sectorNpcs.some(
            (npc) => npc.id === id && npc.locationId === context.field.sourceLocationId
          )
        )
      ),
    wreckClaimOwners: wreckClaimOwners(context.field, options.wreckClaims, options.getCurrentDay()),
  };
}
