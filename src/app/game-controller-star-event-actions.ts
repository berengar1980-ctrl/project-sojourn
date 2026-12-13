import { salvageOfferVisible } from '../core/career-access';
import { interceptPatrolInspection } from './game-controller-free-patrol';
import { controllerStarModel } from './game-controller-models';
import type { ControllerRuntimeContext } from './game-controller-runtime-types';

export function controllerStarEventActions(context: ControllerRuntimeContext) {
  const { economy, state } = context;
  return {
    onSelectNpc: (id: string) => {
      state.selectedNpcId = id || null;
      if (id) context.navigation.selectDestination(null);
      state.panels.star?.update(controllerStarModel(context));
    },
    onAttackNpc: (id: string) => {
      state.selectedNpcId = id;
      if (economy.patrol.inspectionTarget() === id && state.activeShip.role === 'patrol')
        interceptPatrolInspection(context, id);
      else context.engagements.attackNpc(id);
      state.panels.star?.update(controllerStarModel(context));
    },
    eventById: (id: string) =>
      context.world.inForeignSystem()
        ? null
        : (economy.salvageEvents.playerVisible.find(
            (event) =>
              event.id === id &&
              salvageOfferVisible(
                { shipRole: state.activeShip.role, careerLevel: state.missionTestLevel ?? 1 },
                event
              )
          ) ?? null),
    onAcceptEvent: (id: string) => {
      const event = economy.salvageEvents.event(id);
      if (
        event &&
        salvageOfferVisible(
          { shipRole: state.activeShip.role, careerLevel: state.missionTestLevel ?? 1 },
          event
        )
      )
        economy.salvageEvents.acceptForPlayer(id);
    },
  };
}
