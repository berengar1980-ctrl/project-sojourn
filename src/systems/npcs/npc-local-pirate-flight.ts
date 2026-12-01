import type { SectorNpcState } from '../../core/npc-types';
import { localNpcFlightPerformance, securityDroneFlightPerformance } from './npc-local-physical-pose';

export function patrolFlightPerformance(npc: SectorNpcState | undefined, drone: boolean) {
  if (drone) return securityDroneFlightPerformance(npc);
  return npc ? localNpcFlightPerformance(npc, 118) : undefined;
}
