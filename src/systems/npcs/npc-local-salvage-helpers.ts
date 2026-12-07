import { recoverWorkerApproach, workerAtAssignment } from './npc-worker-primitives';
export { cargoUsed, chooseEventChoice } from './npc-worker-primitives';
import { stableHash as hashId } from '../../core/stable-hash';
import { npcOperationalRoleAllowed } from '../operations/ship-operation-permissions';
import type { SectorNpcState } from '../../core/npc-types';
import type { SalvageField, SalvageWreck } from '../../core/salvage-types';
import type { WorldPoint } from '../../core/world-types';
import type { LocalNpcSalvagerState, NpcLocalSalvageOptions } from './npc-local-salvage-types';
import { distance } from '../../core/field-geometry';
import { shipFlightBounds } from '../../core/ship-flight-physics';
import { planWorkApproachRoute } from '../local-space/local-space-navigation';
import { endTrafficLeg } from '../navigation/field-traffic-priority';
import { trafficRouteBodies } from '../navigation/field-traffic-obstacles';
import { moveFieldShip } from '../navigation/field-ship-routing';
import { salvageDroneObstacleAsteroids } from '../salvage/salvage-patrol-geometry';
import { solidFieldRockObstacles } from '../local-space/local-asteroid-footprint';
import { localNpcCruiseSpeed, localNpcFlightPerformance } from './npc-local-physical-pose';
import { advanceSalvageWorkStationKeeping } from '../salvage/salvage-work-navigation';
import { getShipDefinition, resolveShipRuntimeSetup } from '../ships';
import {
  salvageResourceYieldAmount,
  salvageWorkCycleSeconds,
} from '../salvage/salvage-operation-progress';
import { ensureNpcInstalledComponents } from './npc-upgrade-service';
import {
  FIELD_WORK_STANDOFF,
  FIELD_WORK_CLEARANCE,
  workPointFromDirection,
} from '../local-space/local-space-work-geometry';

// Match the player's standard salvage work standoff.
export const APPROACH_DISTANCE = FIELD_WORK_STANDOFF;
export const FLIGHT_SPEED = 82;
export { WORKER_SCAN_SECONDS as SCAN_SECONDS } from './npc-worker-primitives';
export const BASE_CYCLE_SECONDS = 1.4;

export { stableHash as hashId } from '../../core/stable-hash';

export function eligible(npc: SectorNpcState, locationId: string): boolean {
  return npcOperationalRoleAllowed(npc, 'salvage') && workerAtAssignment(npc, locationId);
}

export function wreckRemaining(wreck: SalvageWreck): number {
  return wreck.resources.reduce((sum, entry) => sum + Math.max(0, entry.remainingAmount), 0);
}

export function chooseWreck(
  npc: SectorNpcState,
  field: SalvageField,
  occupied: ReadonlySet<string>
): SalvageWreck | null {
  const candidates = field.wrecks.filter(
    (wreck) =>
      !occupied.has(wreck.id) &&
      (wreckRemaining(wreck) > 0 || wreck.componentStatus === 'available')
  );
  if (candidates.length === 0) return null;
  return (
    [...candidates].sort(
      (a, b) =>
        b.quality - a.quality || wreckRemaining(b) - wreckRemaining(a) || a.id.localeCompare(b.id)
    )[hashId(npc.id) % Math.min(4, candidates.length)] ??
    candidates[0] ??
    null
  );
}

export function workPoint(npcId: string, wreck: SalvageWreck): WorldPoint {
  const angle = ((hashId(npcId + ':' + wreck.id) % 6283) / 1000) % (Math.PI * 2);
  return workPointFromDirection(wreck.position, wreck.radius, APPROACH_DISTANCE, {
    x: Math.cos(angle),
    y: Math.sin(angle),
  });
}

export function recoveryAmount(npc: SectorNpcState, wreck: SalvageWreck): number {
  const ship = getShipDefinition(npc.shipId);
  if (!ship) return 3 + wreck.quality * 2;
  const setup = resolveShipRuntimeSetup(ship, {
    installed: ensureNpcInstalledComponents(npc),
  }).salvage;
  return salvageResourceYieldAmount(
    3 + wreck.quality * 2,
    setup.yieldMultiplier,
    salvageWorkerCrewSkill(npc)
  );
}

export function salvageWorkerCrewSkill(npc: SectorNpcState): number {
  return Math.min(90, 32 + npc.successfulRuns * 2);
}

export function salvageWorkerCycleSeconds(npc: SectorNpcState): number {
  const ship = getShipDefinition(npc.shipId);
  if (!ship) return BASE_CYCLE_SECONDS;
  const setup = resolveShipRuntimeSetup(ship, {
    installed: ensureNpcInstalledComponents(npc),
  }).salvage;
  return salvageWorkCycleSeconds(setup.cycleSeconds, salvageWorkerCrewSkill(npc));
}

export function recoverSalvageApproach(
  options: NpcLocalSalvageOptions,
  ship: LocalNpcSalvagerState,
  npc: SectorNpcState,
  wreck: SalvageWreck,
  dt: number,
  point: WorldPoint,
  assignTarget: (ship: LocalNpcSalvagerState, npc: SectorNpcState) => boolean
): boolean {
  const error = Math.abs(
    distance(ship.position, wreck.position) - wreck.radius - APPROACH_DISTANCE
  );
  return recoverWorkerApproach(
    ship,
    wreck.id,
    error,
    dt,
    false,
    () => {
      const points = planWorkApproachRoute(
        {
          start: ship.position,
          asteroids: [
            ...salvageDroneObstacleAsteroids(options.field),
            ...trafficRouteBodies(options.getTrafficObstacles?.(npc.id) ?? []),
          ],
          clearance: FIELD_WORK_CLEARANCE,
          width: options.field.width,
          height: options.field.height,
        },
        wreck.position,
        wreck.radius + APPROACH_DISTANCE,
        ship.position,
        point
      );
      const endpoint = points[points.length - 1];
      if (!endpoint || points.length < 2) return false;
      ship.routeState = { target: { ...endpoint }, points, index: 1 };
      ship.phase = 'approaching';
      ship.salvageActive = false;
      endTrafficLeg(ship);
      return true;
    },
    () => assignTarget(ship, npc)
  );
}

export function advanceSalvageApproaching(
  options: NpcLocalSalvageOptions,
  ship: LocalNpcSalvagerState,
  npc: SectorNpcState,
  dt: number,
  assignTarget: (ship: LocalNpcSalvagerState, npc: SectorNpcState) => boolean
): void {
  const wreck = options.field.wrecks.find((entry) => entry.id === ship.targetWreckId);
  if (!wreck || (wreckRemaining(wreck) <= 0 && wreck.componentStatus !== 'available')) {
    assignTarget(ship, npc);
    return;
  }
  const saved = ship.routeState?.target;
  const point = saved
    ? workPointFromDirection(wreck.position, wreck.radius, APPROACH_DISTANCE, {
        x: saved.x - wreck.position.x,
        y: saved.y - wreck.position.y,
      })
    : workPoint(npc.id, wreck);
  if (recoverSalvageApproach(options, ship, npc, wreck, dt, point, assignTarget)) return;
  if (
    moveFieldShip(
      ship,
      point,
      localNpcCruiseSpeed(npc, FLIGHT_SPEED),
      dt,
      [
        ...solidFieldRockObstacles(salvageDroneObstacleAsteroids(options.field)),
        ...(options.getTrafficObstacles?.(npc.id) ?? []),
      ],
      FIELD_WORK_CLEARANCE,
      localNpcFlightPerformance(npc, FLIGHT_SPEED),
      shipFlightBounds(options.field.width, options.field.height)
    )
  ) {
    ship.phase = 'scanning';
    ship.scanProgress = 0;
  }
}

export function holdSalvageWorkPoint(
  options: NpcLocalSalvageOptions,
  ship: LocalNpcSalvagerState,
  npc: SectorNpcState,
  wreck: SalvageWreck,
  dt: number
): void {
  const performance = localNpcFlightPerformance(npc, FLIGHT_SPEED);
  advanceSalvageWorkStationKeeping(
    ship,
    workPointFromDirection(wreck.position, wreck.radius, APPROACH_DISTANCE, {
      x: ship.position.x - wreck.position.x,
      y: ship.position.y - wreck.position.y,
    }),
    wreck.position,
    dt,
    performance,
    shipFlightBounds(options.field.width, options.field.height),
    wreck.driftVelocity
  );
}
