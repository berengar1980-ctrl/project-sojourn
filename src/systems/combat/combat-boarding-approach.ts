import type { MutableCombatant } from './strategic-combat-types';
import type { CombatFlightIntent } from './combat-maneuver-utility';
import { distance, normalize } from './strategic-combat-geometry';
import { shipContact } from './combat-ship-contact-geometry';
import { clearCombatRoute } from './combat-maneuver-state';

export const BOARDING_FIRE_RANGE = 650;
export const BOARDING_PREP_RANGE = 1200;
export const BOARDING_APPROACH_TIMEOUT = 10;

/** Leave physical clearance for both hulls, rather than ordering a ram. */
export function preferredBoardingRange(ship: MutableCombatant, enemy: MutableCombatant): number {
  return Math.min(500, Math.max(280, shipContact(ship, enemy).required + 100));
}

export function boardingApproachSeconds(ship: MutableCombatant, enemy: MutableCombatant): number {
  if (ship.subsystems.engine <= 0) return Infinity;
  const toward = normalize(enemy.position.x - ship.position.x, enemy.position.y - ship.position.y);
  const outward = enemy.velocity.x * toward.x + enemy.velocity.y * toward.y;
  const closing = Math.max(25, ship.setup.combatSpeed ?? 120) * 0.8 - Math.max(0, outward);
  const remaining = distance(ship.position, enemy.position) - preferredBoardingRange(ship, enemy);
  return closing > 10 ? Math.max(0, remaining) / closing + 1.5 : Infinity;
}

/** Transition only the navigation order; never replace the shared flight controller. */
export function setBoardingApproach(
  ship: MutableCombatant,
  targetId: string | null,
  elapsed: number
): void {
  if ((ship.boardingApproach?.targetId ?? null) === targetId) return;
  if (targetId) ship.boardingApproach = { targetId, startedAt: elapsed };
  else delete ship.boardingApproach;
  delete ship.flightPass;
  delete ship.regularManeuver;
  delete ship.navigationOrder;
  delete ship.navigationCheckpoint;
  clearCombatRoute(ship);
}

export function boardingApproachIntent(
  ship: MutableCombatant,
  enemy: MutableCombatant
): CombatFlightIntent | null {
  if (
    ship.boardingApproach?.targetId !== enemy.setup.id ||
    ship.tactic === 'flee' ||
    ship.powerFault === 'total' ||
    ship.subsystems.engine <= 0 ||
    enemy.hullHp <= 0 ||
    enemy.shieldHp > 0 ||
    ship.ramApproach
  )
    return null;
  const toward = normalize(enemy.position.x - ship.position.x, enemy.position.y - ship.position.y);
  const preferred = preferredBoardingRange(ship, enemy);
  const range = distance(ship.position, enemy.position);
  const destination = {
    x: enemy.position.x + enemy.velocity.x * 0.6 - toward.x * preferred,
    y: enemy.position.y + enemy.velocity.y * 0.6 - toward.y * preferred,
  };
  return {
    kind: 'boarding',
    destination,
    direction: normalize(destination.x - ship.position.x, destination.y - ship.position.y),
    speedFactor: range > preferred + 180 ? 0.85 : 0.5,
  };
}
