import { workerAtAssignment } from './npc-worker-primitives';
export { cargoUsed, chooseEventChoice } from './npc-worker-primitives';
import { stableHash as hashId } from '../../core/stable-hash';
import { npcOperationalRoleAllowed } from '../operations/ship-operation-permissions';
import type { SectorNpcState } from '../../core/npc-types';
import type { SalvageField, SalvageWreck } from '../../core/salvage-types';
import type { WorldPoint } from '../../core/world-types';
import { getShipDefinition, resolveShipRuntimeSetup } from '../ships';
import {
  salvageResourceYieldAmount,
  salvageWorkCycleSeconds,
} from '../salvage/salvage-operation-progress';
import { ensureNpcInstalledComponents } from './npc-upgrade-service';
import {
  FIELD_WORK_STANDOFF,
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
