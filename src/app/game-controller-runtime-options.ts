import type { ShipDefinition } from '../core/ship-types';
import type { ShipRuntimeOptions } from '../systems/ships';
import type { ControllerRuntimeContext } from './game-controller-runtime-types';

export function controllerShipRuntimeOptions(
  context: ControllerRuntimeContext,
  ship: ShipDefinition = context.state.activeShip
): ShipRuntimeOptions {
  return {
    ...context.crew.runtimeOptions(ship),
    installed: context.loadouts.get(ship),
  };
}
