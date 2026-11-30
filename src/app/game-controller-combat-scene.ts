import type { ControllerRuntimeContext } from './game-controller-runtime-types';
import { createFleetNativeCombatPanel } from '../ui/combat/fleet-native-combat-panel';
import { returnFromCombat } from './game-controller-combat-boarding';
import {
  destroyControllerBoarding,
  destroyControllerCombat,
  destroyControllerSalvage,
  destroyScenePanels,
} from './game-controller-events';

export function mountCombatScene(context: ControllerRuntimeContext, returnToMap: () => void): void {
  const combat = context.engagements.activePlayerCombat();
  if (!combat) return;
  const { state } = context;
  destroyScenePanels(state.panels);
  destroyControllerSalvage(context);
  destroyControllerCombat(context);
  destroyControllerBoarding(context);
  state.localSpace = null;
  state.localNpcMining = null;
  state.embeddedCombat = null;
  state.mode = 'combat';
  context.audio.clearPlayerRcs();
  const fleet = context.engagements.activePlayerFleet();
  const onReturn = () =>
    returnFromCombat(context, combat, returnToMap, () => mountCombatScene(context, returnToMap));
  const returnOptions = context.finishFieldExercise ? { returnLabel: 'ZUM FLEETCOMBAT-MENÜ' } : {};
  state.combatPanel = fleet
    ? createFleetNativeCombatPanel({
        root: context.root,
        combat,
        onReturn,
        ...returnOptions,
        fleet: () => fleet.getSnapshot(),
        getPlayerTargets: () =>
          fleet
            .hostileTargets('player')
            .map((id) => fleet.getActor(id))
            .filter((actor): actor is NonNullable<typeof actor> => actor !== null)
            .map((actor) => ({ id: actor.setup.id, name: actor.setup.name })),
        onSelectTarget: (targetId) => fleet.selectPlayerTarget('player', targetId),
        isComplete: () => Boolean(fleet.boardingService('player')) || fleet.isFinished(),
      })
    : createFleetNativeCombatPanel({ root: context.root, combat, onReturn, ...returnOptions });
  state.shipSwitcher?.destroy();
  state.shipSwitcher = null;
}
