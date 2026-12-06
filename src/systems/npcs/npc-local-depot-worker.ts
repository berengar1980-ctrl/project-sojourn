import { depotTransferReady } from '../../core/logistics-depot';
import type { SectorNpcState } from '../../core/npc-types';
import { shipFlightBounds } from '../../core/ship-flight-physics';
import { solidFieldRockObstacles } from '../local-space/local-asteroid-footprint';
import { moveFieldShip } from '../navigation/field-ship-routing';
import { salvageDroneObstacleAsteroids } from '../salvage/salvage-patrol-geometry';
import { localNpcFlightPerformance } from './npc-local-physical-pose';
import { FLIGHT_SPEED, workPoint } from './npc-local-salvage-helpers';
import type { LocalNpcSalvagerState, NpcLocalSalvageOptions } from './npc-local-salvage-types';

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
  const arrived = moveFieldShip(
    ship,
    workPoint(npc.id, depot),
    performance.combatSpeed,
    dt,
    [
      ...solidFieldRockObstacles(salvageDroneObstacleAsteroids(options.field)),
      ...(options.getTrafficObstacles?.(npc.id) ?? []),
    ],
    65,
    performance,
    shipFlightBounds(options.field.width, options.field.height)
  );
  if (!arrived || !depotTransferReady(ship, depot)) {
    ship.workAccumulator = 0;
    return;
  }
  ship.workAccumulator += dt;
  if (ship.workAccumulator < 2) return;
  options.depotTransfer(npc);
  beginExit();
}
