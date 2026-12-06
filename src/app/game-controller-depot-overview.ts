import type { EconomyResourceDefinition, EconomyResourcePool } from '../core/economy-types';
import { isLogisticsDepotId, PLAYER_DEPOT_APPLICANT } from '../core/logistics-depot';
import type { WorldLocation } from '../core/world-types';
import { economyResources } from '../data/economy/economy-resources';
import type { DepotMapView } from '../features/star-map/star-map-view-model';
import { depotStockSource } from '../systems/economy/logistics-depot-transactions';
import type { NpcDepotCheckpoint } from '../systems/economy/npc-depot-logistics-types';
import type { ControllerRuntimeContext } from './game-controller-runtime-types';
import { createTimedMapReportCache } from './game-controller-star-map-report-cache';

export function buildDepotOverview(
  locations: readonly Pick<WorldLocation, 'id' | 'name'>[],
  resources: readonly EconomyResourceDefinition[],
  pools: Readonly<Record<string, EconomyResourcePool>>,
  state: NpcDepotCheckpoint,
  day: number
): readonly DepotMapView[] {
  const depotLocations = locations.filter((location) => isLogisticsDepotId(location.id));
  return depotLocations.map((location) => {
    const source = depotStockSource(location.id);
    const stock = resources.flatMap((resource) => {
      const quantity = Math.max(0, Math.floor(pools[resource.id]?.physicalStocks?.[source] ?? 0));
      return quantity ? [{ id: resource.id, name: resource.name, quantity }] : [];
    });
    const leases = state.leases.filter((lease) => lease.depotId === location.id);
    const own = leases.find((lease) => lease.npcId === PLAYER_DEPOT_APPLICANT);
    const outstanding = Boolean(own && Object.keys(own.lots).length);
    return {
      id: location.id,
      name: location.name,
      stock: stock.reduce((total, resource) => total + resource.quantity, 0),
      resources: stock,
      occupiedSlots: leases.length,
      slots: 2 + (state.extraSlots?.[location.id] ?? 0),
      playerState: own ? 'licensed' : state.playerRequest === location.id ? 'waiting' : 'none',
      ...(own
        ? {
            remaining: own.remaining,
            outstanding,
            grantSerial: state.lastWon[PLAYER_DEPOT_APPLICANT] ?? 0,
            ...(!outstanding ? { expiresIn: Math.max(0, 7 - (day - own.lastActivityDay)) } : {}),
          }
        : {}),
    };
  });
}

const readDepotReport = createTimedMapReportCache<readonly DepotMapView[]>(800);
const announcedGrant = new WeakMap<object, number>();

export function controllerDepotOverview(context: ControllerRuntimeContext): readonly DepotMapView[] {
  const { economy } = context;
  const logistics = economy.npcs?.depotLogistics;
  if (!logistics || context.world.inForeignSystem()) return [];
  const world = context.world.world();
  const day = economy.situations.currentDay;
  const depots = readDepotReport(economy, world.id + ':' + day, () => {
    const pools = economy.simulation.pools;
    return buildDepotOverview(world.locations, economyResources, pools, logistics.exportState(), day);
  });
  const granted = depots.find((depot) => depot.playerState === 'licensed');
  if (granted?.grantSerial !== undefined && announcedGrant.get(economy) !== granted.grantSerial) {
    announcedGrant.set(economy, granted.grantSerial);
    context.systemLog.write('DEPOT > KONZESSION ERTEILT · ' + granted.name.toUpperCase());
  }
  return depots;
}
