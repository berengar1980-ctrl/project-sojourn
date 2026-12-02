import type { LocalAsteroid } from '../../core/local-space-types';
import { isSecurityDrone } from '../../core/security-drone';
import { shipFlightBounds } from '../../core/ship-flight-physics';
import { solidFieldRockObstacles } from '../local-space/local-asteroid-footprint';
import { moveFieldShip, type FieldRouteObstacle } from '../navigation/field-ship-routing';
import type { PirateRuntime } from './npc-local-pirate-geometry';
import type { SectorNpcState } from '../../core/npc-types';
import {
  localNpcFlightPerformance,
  securityDroneFlightPerformance,
} from './npc-local-physical-pose';

export function patrolFlightPerformance(npc: SectorNpcState | undefined, drone: boolean) {
  const performance = drone
    ? securityDroneFlightPerformance(npc)
    : npc
      ? localNpcFlightPerformance(npc, 118)
      : undefined;
  return { performance, cruiseSpeed: performance?.combatSpeed ?? 118 };
}

/** One patrol goal and one shared flight step per tick. */
export function flyArmedFieldPatrol(
  ship: PirateRuntime,
  operator: SectorNpcState | undefined,
  rocks: readonly LocalAsteroid[],
  dt: number,
  width: number,
  height: number,
  traffic: readonly FieldRouteObstacle[]
): void {
  const obstacles = [...solidFieldRockObstacles(rocks), ...traffic];
  const points = Array.from({ length: 8 }, (_, index) => {
    const angle = (index * Math.PI) / 4;
    return {
      x: width * (0.5 + 0.3 * Math.cos(angle)),
      y: height * (0.5 + 0.3 * Math.sin(angle)),
    };
  });
  const bearing = Math.atan2(ship.position.y - height / 2, ship.position.x - width / 2);
  const next = (((Math.round(bearing / (Math.PI / 4)) + 1) % 8) + 8) % 8;
  const saved = ship.routeState?.target;
  const point =
    points.find((candidate) => saved && candidate.x === saved.x && candidate.y === saved.y) ??
    points[next]!;
  const { performance, cruiseSpeed } = patrolFlightPerformance(
    operator,
    isSecurityDrone(ship.npcId)
  );
  moveFieldShip(
    ship,
    point,
    cruiseSpeed,
    dt,
    obstacles,
    40,
    performance,
    shipFlightBounds(width, height),
    { radius: 90 }
  );
}
