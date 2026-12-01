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
