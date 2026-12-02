import { salvageOfferVisible } from '../core/career-access';
import type { ControllerRuntimeContext } from './game-controller-runtime-types';

export function controllerStarEventActions(context: ControllerRuntimeContext) {
  const { economy, state } = context;
  return {
    eventById: (id: string) =>
      context.world.inForeignSystem()
        ? null
        : (economy.salvageEvents.playerVisible.find(
            (event) => event.id === id && salvageOfferVisible({ shipRole: state.activeShip.role }, event)
          ) ?? null),
    onAcceptEvent: (id: string) => {
      const event = economy.salvageEvents.event(id);
      if (event && salvageOfferVisible({ shipRole: state.activeShip.role }, event))
        economy.salvageEvents.acceptForPlayer(id);
    },
  };
}
