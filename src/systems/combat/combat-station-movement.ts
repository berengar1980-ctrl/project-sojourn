import { movePowerlessCombatant, performCombatThrust } from './strategic-combat-movement';
import { normalize } from './strategic-combat-geometry';
import type { AsteroidImpactClaim } from './field-contact-authority';
import type { InertialPlanningBudget } from '../navigation/inertial-planning-budget';
import type {
  MutableCombatant,
  CombatPoint,
  StrategicCombatArenaOptions,
} from './strategic-combat-types';

/** A mission orders a position, not a second flight model. */
export function moveCombatantToStation(
  ship: MutableCombatant,
  target: CombatPoint,
  arena: StrategicCombatArenaOptions,
  dt: number,
  claimImpact?: AsteroidImpactClaim,
  budget?: InertialPlanningBudget
): void {
  if (ship.hullHp <= 0) return;
  if (ship.powerFault === 'total') {
    movePowerlessCombatant(ship, ship, arena, dt, claimImpact);
    return;
  }
  ship.tactic = 'fight';
  ship.combatIntent = 'KAPSELWACHE';
  const dx = target.x - ship.position.x;
  const dy = target.y - ship.position.y;
  const direction = normalize(dx, dy);
  performCombatThrust(
    ship,
    ship,
    dt,
    arena,
    direction,
    Math.hypot(dx, dy) > 45 ? 0.65 : 0,
    undefined,
    claimImpact,
    budget,
    false,
    target
  );
}
