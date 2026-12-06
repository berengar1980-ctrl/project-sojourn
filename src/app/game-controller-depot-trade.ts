import type { ControllerRuntimeContext } from './game-controller-runtime-types';
import { economyResources } from '../data/economy/economy-resources';
import { isLogisticsDepotId } from '../core/logistics-depot';
import {
  deliverPlayerDepotCargo,
  quoteDepotDelivery,
} from '../systems/economy/logistics-depot-transactions';

export function controllerDepotTrade(context: ControllerRuntimeContext) {
  const { economy } = context;
  const depotId = context.navigation.getSnapshot().currentLocationId;
  if (!depotId || !isLogisticsDepotId(depotId)) return {};
  const options = {
    depotId,
    role: context.state.activeShip.role,
    trade: economy.trade,
    markets: economy.markets,
    pools: economy.simulation.pools,
    resources: economyResources,
    ...(economy.npcs.depotLogistics ? { wallet: economy.npcs.depotLogistics } : {}),
  };
  return {
    depotTrade: {
      quote: () => quoteDepotDelivery(options),
      unload: () => deliverPlayerDepotCargo(options),
    },
  };
}
