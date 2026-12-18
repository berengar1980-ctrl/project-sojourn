import type { CombatPoint, StrategicCombatantSetup } from './strategic-combat-types';

export interface NativeDuelShip {
  readonly id: string;
  readonly team: string;
  readonly setup: StrategicCombatantSetup;
  /** Existing world-space pose when a ship hands off to native combat. */
  readonly position?: CombatPoint;
  readonly velocity?: CombatPoint;
  readonly headingRadians?: number;
}

/** Optional encounter policy; ordinary fleet/PvP callers never supply it. */
export interface FleetEncounterPolicy {
  readonly externalTargetId: string;
  readonly stationTarget: (actorId: string) => CombatPoint | undefined;
  readonly priorityTargetId: (actorId: string) => string | undefined;
}
