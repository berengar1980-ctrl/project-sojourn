import { DEPOT_TRANSFER_SECONDS, depotTransferReady } from '../../core/logistics-depot';
import type { SectorNpcState } from '../../core/npc-types';
import { shipFlightBounds } from '../../core/ship-flight-physics';
import { solidFieldRockObstacles } from '../local-space/local-asteroid-footprint';
import { planMiningApproachRoute } from '../local-space/local-space-navigation';
import { trafficRouteBodies } from '../navigation/field-traffic-obstacles';
import { endTrafficLeg } from '../navigation/field-traffic-priority';
import { advanceSalvageWorkStationKeeping } from '../salvage/salvage-work-navigation';
import { moveFieldShip } from '../navigation/field-ship-routing';
import { salvageDroneObstacleAsteroids } from '../salvage/salvage-patrol-geometry';
import { localNpcFlightPerformance } from './npc-local-physical-pose';
import { FLIGHT_SPEED } from './npc-local-salvage-helpers';
import { workPointFromDirection } from '../local-space/local-space-work-geometry';
import type { SalvageWreck } from '../../core/salvage-types';
import type { WorldPoint } from '../../core/world-types';
import type { LocalNpcSalvagerState, NpcLocalSalvageOptions } from './npc-local-salvage-types';

const DEPOT_STANDOFF = 105;
const DEPOT_CLEARANCE = 65;

/** Prefer the ship's current side of the depot, not a random far-side berth. */
export function depotApproachPoint(ship: WorldPoint, depot: SalvageWreck): WorldPoint {
  const dx = ship.x - depot.position.x;
  const dy = ship.y - depot.position.y;
  return workPointFromDirection(depot.position, depot.radius, DEPOT_STANDOFF, {
    x: dx || (dy === 0 ? 1 : 0),
    y: dy,
  });
}

/** Depot task policy only. The existing field worker owns pose, contacts and exit. */
export function advanceDepotWorker(
  ship: LocalNpcSalvagerState,
  npc: SectorNpcState,
  dt: number,
  options: NpcLocalSalvageOptions,
  beginExit: () => void
): void {
  if (npc.autonomy?.depotVisit === 'departing') {
    beginExit();
    return;
  }
  const depot = options.field.wrecks.find((wreck) => wreck.id === options.locationId);
  if (!depot || !options.depotTransfer) return;
  ship.phase = 'approaching';
  ship.targetWreckId = depot.id;
  ship.salvageActive = false;
  const performance = localNpcFlightPerformance(npc, FLIGHT_SPEED);
  const bounds = shipFlightBounds(options.field.width, options.field.height);
  if (depotTransferReady(ship, depot)) {
    delete ship.routeState;
    endTrafficLeg(ship);
    advanceSalvageWorkStationKeeping(
      ship,
      depotApproachPoint(ship.position, depot),
      depot.position,
      dt,
      performance,
      bounds,
      depot.driftVelocity
    );
    ship.workAccumulator = depotTransferReady(ship, depot) ? ship.workAccumulator + dt : 0;
    if (ship.workAccumulator >= DEPOT_TRANSFER_SECONDS) {
      options.depotTransfer(npc);
      beginExit();
    }
    return;
  }
  ship.workAccumulator = 0;
  const rocks = salvageDroneObstacleAsteroids(options.field);
  const traffic = options.getTrafficObstacles?.(npc.id) ?? [];
  const target = rocks.find((rock) => rock.id === depot.id);
  if (!target) return;
  const preferred = depotApproachPoint(ship.position, depot);
  const saved = ship.routeState?.target;
  const savedRange = saved ? Math.hypot(saved.x - depot.position.x, saved.y - depot.position.y) : 0;
  if (saved && Math.abs(savedRange - depot.radius - DEPOT_STANDOFF) > 12) delete ship.routeState;
  let point = ship.routeState && saved ? saved : preferred;
  if (!ship.routeState) {
    const route = planMiningApproachRoute({
      start: ship.position,
      target,
      preferredApproach: preferred,
      surfaceDistance: DEPOT_STANDOFF,
      asteroids: [...rocks, ...trafficRouteBodies(traffic)],
      clearance: DEPOT_CLEARANCE,
      width: options.field.width,
      height: options.field.height,
    });
    if (route.length >= 2) {
      point = route[route.length - 1]!;
      ship.routeState = { target: point, points: route, index: 1 };
    }
  }
  const remaining = Math.hypot(point.x - ship.position.x, point.y - ship.position.y);
  const approachSpeed = Math.min(performance.combatSpeed, Math.max(12, remaining * 0.6));
  moveFieldShip(
    ship,
    point,
    approachSpeed,
    dt,
    [...solidFieldRockObstacles(rocks), ...traffic],
    DEPOT_CLEARANCE,
    performance,
    bounds
  );
}
