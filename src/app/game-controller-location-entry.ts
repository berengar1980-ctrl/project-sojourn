import { shipRoleSupports } from '../core/ship-types';
import type { ControllerRuntimeContext } from './game-controller-runtime-types';
import { salvageOfferVisible } from '../core/career-access';
import { enteredMiningLocation, enteredSalvageLocation } from './game-controller-models';
import { runSceneZoomTransition } from '../ui/scene-transition';
import { fieldWorldFor } from './game-controller-field-world-bridge';

/** Route sector arrivals into existing local scenes without coupling to the controller module. */
export function handleControllerLocationEntry(
  context: ControllerRuntimeContext,
  currentLocationId: string | null,
  mountMining: () => void,
  mountSalvage: () => void
): void {
  const { state, economy } = context;
  if (
    state.mode === 'star-map' &&
    state.previousLocationId !== currentLocationId &&
    currentLocationId &&
    shipRoleSupports(state.activeShip.role, 'salvage') &&
    fieldWorldFor(context)
      .combatWrecks(currentLocationId)
      .some((wreck) => wreck.resources.some((resource) => resource.remainingAmount > 0))
  ) {
    runSceneZoomTransition(context.root, mountSalvage);
    return;
  }
  if (
    enteredMiningLocation(
      state.mode,
      state.previousLocationId,
      currentLocationId,
      economy.scenario.world
    )
  ) {
    runSceneZoomTransition(context.root, mountMining);
    return;
  }
  const event = economy.salvageEvents.event(currentLocationId);
  const visible =
    event !== null &&
    salvageOfferVisible(
      { shipRole: state.activeShip.role, careerLevel: state.missionTestLevel ?? 1 },
      event
    );
  const enteredSalvage =
    state.mode === 'star-map' &&
    state.previousLocationId !== currentLocationId &&
    (enteredSalvageLocation(
      state.mode,
      state.previousLocationId,
      currentLocationId,
      economy.scenario.world
    ) ||
      visible);
  if (enteredSalvage) {
    if (visible) {
      economy.salvageEvents.acceptForPlayer(currentLocationId!);
    }
    runSceneZoomTransition(context.root, mountSalvage);
    return;
  }
  // A live distress/salvage event may expire or be resolved by an NPC en route.
  // Arriving at its former coordinates must never fail without feedback.
  if (
    state.mode === 'star-map' &&
    state.previousLocationId !== currentLocationId &&
    (currentLocationId?.startsWith('salvage-distress-') ||
      currentLocationId?.startsWith('salvage-special-'))
  ) {
    context.systemLog.write('SIGNAL > KONTAKT ERLOSCHEN · NOTFALL BEHOBEN ODER BEREITS GEBORGEN');
  }
}
