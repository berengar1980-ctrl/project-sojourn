import type { MutableCombatant } from './strategic-combat-types';

/** New orders and opponent changes invalidate the old target's maneuver, not the ship. */
export function resetCombatManeuverPlan(ship: MutableCombatant, elapsed: number): void {
  ship.strategy = null;
  ship.nextStrategyReviewAt = elapsed;
  delete ship.flightPass;
  delete ship.ramApproach;
  ship.asteroidRoute = [];
  delete ship.asteroidRouteOrigin;
  delete ship.asteroidRouteGoal;
  ship.nextAsteroidRouteAt = 0;
  delete ship.lastEnemyHpObserved;
  delete ship.lastProgressAt;
  delete ship.stalledPlanKind;
  delete ship.stalledPlanFacing;
  delete ship.lastPlanPhaseChangeAt;
  delete ship.lastContactReviewAt;
}
