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
  const concession = economy.npcs.depotLogistics?.player;
  if (options.role === 'freighter' && concession) {
    return {
      depotTrade: {
        quote: (capacity: number) => concession.quote(depotId, capacity),
        unload: (capacity: number) =>
          concession.execute(depotId, capacity, economy.situations.currentDay, economy.trade),
      },
    };
  }
  return {
    depotTrade: {
      quote: () => {
        const quote = quoteDepotDelivery(options);
        return concession?.hasOutstanding()
          ? { ...quote, eligible: false, quantity: 0, payout: 0, status: 'OFFENE DEPOTFRACHT' }
          : quote;
      },
      unload: () =>
        concession?.hasOutstanding() ? null : deliverPlayerDepotCargo(options),
    },
  };
}
