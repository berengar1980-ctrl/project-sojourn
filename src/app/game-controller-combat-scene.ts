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
        audio: context.audio.combat,
        root: context.root,
        combat,
        onReturn,
        ...returnOptions,
        fleet: () => fleet.getSnapshot(),
        canAttackTarget: (targetId) => {
          const target = fleet.getActor(targetId);
          return Boolean(
            state.activeShip.role !== 'allrounder' &&
            target &&
            targetId !== 'player' &&
            target.hullHp > 0 &&
            !fleet.hasEscaped(targetId) &&
            !fleet.isFinished()
          );
        },
        onAttackTarget: (targetId) => context.engagements.attackActiveFleetTarget(targetId),
        isComplete: () => Boolean(fleet.boardingService('player')) || fleet.isFinished(),
      })
    : createFleetNativeCombatPanel({
        audio: context.audio.combat,
        root: context.root,
        combat,
        onReturn,
        ...returnOptions,
      });
  state.shipSwitcher?.destroy();
  state.shipSwitcher = null;
}
