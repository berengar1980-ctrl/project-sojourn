import type { MutableCombatant } from './strategic-combat-types';

/** Discard the route of a superseded tactical order, without changing physical pose. */
export function clearCombatRoute(ship: MutableCombatant): void {
  ship.asteroidRoute = [];
  delete ship.asteroidRouteOrigin;
  delete ship.asteroidRouteGoal;
  ship.nextAsteroidRouteAt = 0;
}

/** New orders and opponent changes invalidate the old target's maneuver, not the ship. */
export function resetCombatManeuverPlan(ship: MutableCombatant, elapsed: number): void {
  delete ship.navigationCheckpoint;
  delete ship.navigationOrder;
  ship.strategy = null;
  ship.nextStrategyReviewAt = elapsed;
  delete ship.flightPass;
  delete ship.regularManeuver;
  delete ship.nextWeaponReviewAt;
  delete ship.nextBoardingReviewAt;
  delete ship.boardingApproach;
  delete ship.tractorLockSourceId;
  delete ship.ramApproach;
  clearCombatRoute(ship);
  delete ship.lastEnemyHpObserved;
  delete ship.lastProgressAt;
  delete ship.stalledPlanKind;
  delete ship.stalledPlanFacing;
  delete ship.lastPlanPhaseChangeAt;
  delete ship.lastContactReviewAt;
}
