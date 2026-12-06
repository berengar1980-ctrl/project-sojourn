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
      const stored = pools[resource.id]?.physicalStocks?.[source] ?? 0;
      const quantity = Math.max(0, Math.floor(stored));
      return quantity ? [{ id: resource.id, name: resource.name, quantity }] : [];
    });
    const leases = state.leases.filter((lease) => lease.depotId === location.id);
    const own = leases.find((lease) => lease.npcId === PLAYER_DEPOT_APPLICANT);
    const outstanding = Boolean(own && Object.keys(own.lots).length);
    const playerState = own ? 'licensed' : state.playerRequest === location.id ? 'waiting' : 'none';
    const expiresIn =
      own && !outstanding ? Math.max(0, 7 - (day - own.lastActivityDay)) : undefined;
    return {
      id: location.id,
      name: location.name,
      stock: stock.reduce((total, resource) => total + resource.quantity, 0),
      resources: stock,
      occupiedSlots: leases.length,
      slots: 2 + (state.extraSlots?.[location.id] ?? 0),
      playerState,
      ...(own
        ? {
            remaining: own.remaining,
            outstanding,
            grantSerial: state.lastWon[PLAYER_DEPOT_APPLICANT] ?? 0,
            ...(expiresIn === undefined ? {} : { expiresIn }),
          }
        : {}),
    };
  });
}

const readDepotReport = createTimedMapReportCache<readonly DepotMapView[]>(800);
const announcedGrant = new WeakMap<object, number>();
const requestRevision = new WeakMap<object, number>();

type DepotOverview = readonly DepotMapView[];

export function controllerDepotOverview(context: ControllerRuntimeContext): DepotOverview {
  const { economy } = context;
  const logistics = economy.npcs?.depotLogistics;
  if (!logistics || context.world.inForeignSystem()) return [];
  const world = context.world.world();
  const day = economy.situations.currentDay;
  const revision = requestRevision.get(economy) ?? 0;
  const key = world.id + ':' + day + ':' + revision;
  const depots = readDepotReport(economy, key, () => {
    const pools = economy.simulation.pools;
    const state = logistics.exportState();
    return buildDepotOverview(world.locations, economyResources, pools, state, day);
  });
  const granted = depots.find((depot) => depot.playerState === 'licensed');
  if (granted?.grantSerial !== undefined && announcedGrant.get(economy) !== granted.grantSerial) {
    announcedGrant.set(economy, granted.grantSerial);
    context.systemLog.write('DEPOT > KONZESSION ERTEILT · ' + granted.name.toUpperCase());
  }
  return depots;
}

export function requestControllerDepotConcession(
  context: ControllerRuntimeContext,
  id: string
): void {
  const { economy } = context;
  if (context.state.activeShip.role !== 'freighter' || context.world.inForeignSystem()) return;
  const location = context.world.world().locations.find((entry) => entry.id === id);
  if (!location || !isLogisticsDepotId(id)) return;
  const player = economy.npcs.depotLogistics?.player;
  if (!player?.request(id, economy.situations.currentDay)) return;
  requestRevision.set(economy, (requestRevision.get(economy) ?? 0) + 1);
  context.systemLog.write('DEPOT > BEWERBUNG REGISTRIERT · ' + location.name.toUpperCase());
  controllerDepotOverview(context);
}
