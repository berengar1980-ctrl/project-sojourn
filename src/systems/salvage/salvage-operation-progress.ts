import { scanMeasurementProgress } from '../scanning/scanner-service';
import type { SalvageLocalPhase } from '../../core/salvage-types';
import { salvageWorkTimeMultiplier, salvageYieldMultiplier } from '../crew/crew-skill-effects';

export const INSPECTION_SECONDS = 2.8;
export const DISTRESS_DIAGNOSIS_SECONDS = 3;

export function salvageWorkCycleSeconds(baseSeconds: number, crewSkill: number): number {
  return Math.max(0.05, baseSeconds * salvageWorkTimeMultiplier(crewSkill));
}

export function advanceSalvageCycleProgress(
  elapsed: number,
  deltaSeconds: number,
  baseSeconds: number,
  crewSkill: number
): { readonly elapsed: number; readonly completed: boolean } {
  const next = elapsed + deltaSeconds;
  const cycleSeconds = salvageWorkCycleSeconds(baseSeconds, crewSkill);
  return next < cycleSeconds
    ? { elapsed: next, completed: false }
    : { elapsed: next - cycleSeconds, completed: true };
}

export function salvageComponentCycleSeconds(salvageSeconds: number): number {
  return Math.max(2.5, salvageSeconds * 1.45);
}

export function salvageComponentCycleSecondsForCrew(
  baseSeconds: number,
  crewSkill: number
): number {
  return salvageComponentCycleSeconds(salvageWorkCycleSeconds(baseSeconds, crewSkill));
}

export function salvageComponentCycleComplete(
  elapsed: number,
  baseSeconds: number,
  crewSkill: number
): boolean {
  return elapsed >= salvageComponentCycleSecondsForCrew(baseSeconds, crewSkill);
}

export function salvageResourceYieldAmount(
  baseAmount: number,
  equipmentMultiplier: number,
  crewSkill: number
): number {
  return Math.max(
    1,
    Math.round(baseAmount * equipmentMultiplier * salvageYieldMultiplier(crewSkill))
  );
}

export function salvageOperationProgress(
  phase: SalvageLocalPhase,
  elapsed: number,
  salvageSeconds: number,
  componentSeconds: number
): number | null {
  if (phase === 'inspecting') return scanMeasurementProgress(elapsed, INSPECTION_SECONDS);
  if (phase === 'diagnosing') return scanMeasurementProgress(elapsed, DISTRESS_DIAGNOSIS_SECONDS);
  if (phase === 'stripping') return Math.min(1, elapsed / salvageSeconds);
  if (phase === 'extracting-component') return Math.min(1, elapsed / componentSeconds);
  return null;
}

export function salvageOperationProgressForCrew(
  phase: SalvageLocalPhase,
  elapsed: number,
  baseCycleSeconds: number,
  crewSkill: number
): number | null {
  const salvageSeconds = salvageWorkCycleSeconds(baseCycleSeconds, crewSkill);
  return salvageOperationProgress(
    phase,
    elapsed,
    salvageSeconds,
    salvageComponentCycleSecondsForCrew(baseCycleSeconds, crewSkill)
  );
}
