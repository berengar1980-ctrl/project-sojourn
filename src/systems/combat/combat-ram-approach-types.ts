import type { ShieldImpactEffect } from '../../core/shield-types';

/** Persistent geometric ram choice, independent of the opponent's tactic label. */
export interface RamApproachState {
  side: -1 | 1;
  phase: 'flank' | 'impact';
  flankDirection?: { x: number; y: number };
  intercept?: boolean;
  impactElapsedSeconds?: number;
  /** Consecutive seconds without adequate closing speed during a charge. */
  stalledSeconds?: number;
  retryCooldownSeconds?: number;
}

/** Ram approach and short-lived visual state owned by the existing combat actor. */
export interface CombatRamState {
  ramApproach?: RamApproachState;
  ramImpactAt?: number;
  ramShieldImpacts?: ShieldImpactEffect[];
}
