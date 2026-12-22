import { retainOrdnance } from './fleet-ordnance';
import { runtimeCombatant, runtimeEnemy } from './strategic-combat-runtime';
import { resetCombatManeuverPlan } from './combat-maneuver-state';
import { recordCombatLog } from './strategic-combat-telemetry';
import type {
  MutableCombatant,
  StrategicCombatRuntime,
  StrategicCombatSide,
} from './strategic-combat-types';

/**
 * The same survivor resumes against the NEXT real opponent. The opponent's
 * AI, position and cooldowns continue to be owned by its existing service.
 * Used only by the transient FleetCombat coordinator, never regular 1vs1.
 */
export function retargetNativeFleetSurvivor(
  runtime: StrategicCombatRuntime,
  side: StrategicCombatSide,
  opponent: MutableCombatant,
  orphaned = false
): boolean {
  if (opponent.hullHp <= 0) return false;
  // The fleet coordinator may release a survivor whose target escaped in
  // another service; that service cannot tick to produce its own winner.
  if (orphaned) {
    if (runtime.winner !== null) return false;
  } else if (
    runtime.winner !== side ||
    (runtime.outcomeReason !== 'destruction' && runtime.outcomeReason !== 'escape')
  ) {
    return false;
  }
  const survivor = runtimeCombatant(runtime, side);
  if (survivor.hullHp <= 0 || survivor === opponent || runtimeEnemy(runtime, side) === opponent)
    return false;
  return redirectNativeFleetTarget(runtime, side, opponent);
}

/** Redirect a fleet-owned ONE-SIDED actor without changing its AI owner. */
export function redirectNativeFleetTarget(
  runtime: StrategicCombatRuntime,
  side: StrategicCombatSide,
  opponent: MutableCombatant
): boolean {
  const survivor = runtimeCombatant(runtime, side);
  if (survivor.hullHp <= 0 || opponent.hullHp <= 0 || survivor === opponent) return false;
  if (runtimeEnemy(runtime, side) === opponent) return false;
  if (runtime.outcomeReason === 'boarding') return false;
  // Existing live actor objects keep their positions, shields and cooldowns.
  retainOrdnance(runtime);
  // Local contact anchors and the render history belong to the previous pair.
  // Keep the durable action log, never replay these flashes on the new target.
  runtime.lastImpact = null;
  runtime.recentImpacts.length = 0;
  Object.assign(runtime, side === 'attacker' ? { defender: opponent } : { attacker: opponent });
  runtime.winner = null;
  runtime.outcomeReason = null;
  runtime.boardingInitiator = null;
  runtime.grapple = null;
  // Per-service timestamps belong to the former pair. The fleet guard
  // retains cooldowns for each physical pair even when drivers change.
  delete runtime.lastRamImpactAt;
  runtime.beams.length = 0;
  resetCombatManeuverPlan(survivor, runtime.elapsedSeconds);
  runtime.lastEvent = survivor.setup.name + ': NEUES ZIEL ' + opponent.setup.name;
  recordCombatLog(runtime, side, 'action', 'FLEET_RETARGET ' + opponent.setup.id);
  return true;
}
