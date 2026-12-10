import { fieldWorkerStepLimit } from '../navigation/field-simulation-lod';
import { boundedSimulationStep, COMBAT_STEP_SECONDS } from '../../core/simulation-step';
import { npcCargoUsed } from '../economy/npc-cargo';
import type { SectorNpcState } from '../../core/npc-types';

export const WORKER_SCAN_SECONDS = 5;

export function workerStepSeconds(deltaSeconds: number): number {
  return boundedSimulationStep(deltaSeconds, fieldWorkerStepLimit(COMBAT_STEP_SECONDS));
}

export function workerCargoFull(npc: SectorNpcState): boolean {
  return npcCargoUsed(npc) >= Math.max(1, Math.floor(npc.cargoCapacity));
}

export function workerCombatSuspended(npc: SectorNpcState): boolean {
  return Boolean(npc.combatMovement) || (npc.combatRecoverySeconds ?? 0) > 0;
}

export function workerAtAssignment(npc: SectorNpcState, locationId: string): boolean {
  return (
    npc.workLocationId === locationId &&
    npc.locationId === locationId &&
    npc.hullHp > 0 &&
    npc.retiredUntilDay === undefined &&
    !npc.travel &&
    !workerCombatSuspended(npc) &&
    npc.autonomy?.phase === 'working'
  );
}

interface WorkerScanState {
  scanProgress: number;
}

export function advanceWorkerScan(
  ship: WorkerScanState,
  dt: number,
  durationSeconds = WORKER_SCAN_SECONDS
): boolean {
  ship.scanProgress = Math.min(1, ship.scanProgress + dt / Math.max(0.05, durationSeconds));
  return ship.scanProgress >= 1;
}

export function workerMustExit(npc: SectorNpcState, accepted: number): boolean {
  return accepted <= 0 || workerCargoFull(npc);
}

export { npcCargoUsed as cargoUsed } from '../economy/npc-cargo';

interface WorkerEventChoice {
  readonly risk: 'safe' | 'controlled' | 'risky' | 'high_risk';
}

export function chooseEventChoice<T extends WorkerEventChoice>(
  npc: SectorNpcState,
  choices: readonly T[]
): T | null {
  if (choices.length === 0) return null;
  const rank = { safe: 0, controlled: 1, risky: 2, high_risk: 3 } as const;
  const risky = npc.workRiskPreference === 'risky';
  return (
    [...choices].sort((a, b) =>
      risky ? rank[b.risk] - rank[a.risk] : rank[a.risk] - rank[b.risk]
    )[0] ?? null
  );
}

/** Pursuit is measured separately from ordinary traffic progress. */
export interface WorkerApproachRecovery {
  targetId: string;
  bestError: number;
  elapsed: number;
  idle: number;
  retried: boolean;
  rejected: string[];
}

interface WorkerApproachOwner {
  workRecovery?: WorkerApproachRecovery;
}

export function validWorkerApproachRecovery(value: unknown): boolean {
  if (value === undefined) return true;
  if (!value || typeof value !== 'object') return false;
  const state = value as WorkerApproachRecovery;
  return (
    typeof state.targetId === 'string' &&
    [state.bestError, state.elapsed, state.idle].every(
      (number) => Number.isFinite(number) && number >= 0
    ) &&
    typeof state.retried === 'boolean' &&
    Array.isArray(state.rejected) &&
    state.rejected.every((id) => typeof id === 'string')
  );
}

export function rejectedWorkerTargets(ship: WorkerApproachOwner): readonly string[] {
  return ship.workRecovery?.rejected ?? [];
}

/** Extraction resets the pursuit, but rejected targets remain excluded this visit. */
export function resetWorkerApproach(ship: WorkerApproachOwner): void {
  if (ship.workRecovery) {
    ship.workRecovery.targetId = '';
    ship.workRecovery.elapsed = 0;
    ship.workRecovery.idle = 0;
    ship.workRecovery.retried = false;
  }
}

/** At most one alternate berth, then reject the target. No extra movement solver. */
export function recoverWorkerApproach(
  ship: WorkerApproachOwner,
  targetId: string,
  error: number,
  dt: number,
  blocked: boolean,
  alternate: () => boolean,
  switchTarget: () => void
): boolean {
  if (ship.workRecovery?.targetId !== targetId) {
    ship.workRecovery = {
      targetId,
      bestError: error,
      elapsed: 0,
      idle: 0,
      retried: false,
      rejected: [...rejectedWorkerTargets(ship)],
    };
  }
  const state = ship.workRecovery!;
  state.elapsed += dt;
  state.idle += dt;
  if (state.bestError - error >= 8) {
    state.bestError = error;
    state.idle = 0;
  }
  if (!blocked && state.idle < 30 && state.elapsed < 120) return false;
  if (!state.retried && alternate()) {
    state.retried = true;
    state.bestError = error;
    state.elapsed = 0;
    state.idle = 0;
    return true;
  }
  if (!state.rejected.includes(targetId)) state.rejected.push(targetId);
  switchTarget();
  return true;
}
