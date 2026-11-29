import type { ControllerRuntimeContext } from './game-controller-runtime-types';
import { tickLegalDetention } from './game-controller-law-enforcement';
import { tickCustoms } from './game-controller-customs';
import { refreshPausedControllerScene } from './game-controller-scene-tick';

/** Paused simulations and modal combat results stop world updates. */
export function skipControllerTickForCombatResult(
  context: ControllerRuntimeContext,
  deltaSeconds: number
): boolean {
  const { state } = context;
  if (state.simulationPaused) {
    refreshPausedControllerScene(context);
    return true;
  }
  if (state.combatResultPending) return true;
  state.combatReengageSeconds = Math.max(
    0,
    state.combatReengageSeconds - Math.max(0, deltaSeconds)
  );
  return tickLegalDetention(context, deltaSeconds) || tickCustoms(context);
}
