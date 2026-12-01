import type { MutableCombatant } from './strategic-combat-types';
import { combatFlightAuthority } from './combat-power-service';
import {
  activateShipBoost,
  stopShipBoost,
  updateShipBoost,
} from '../../core/ship-flight-physics';

export { BOOST_DURATION_SECONDS, BOOST_COOLDOWN_SECONDS } from '../../core/ship-flight-physics';

export function activateCombatBoost(ship: MutableCombatant): boolean {
  return activateShipBoost(ship, combatFlightAuthority(ship));
}

export function stopCombatBoost(ship: MutableCombatant): void {
  stopShipBoost(ship);
}

export function updateCombatBoost(ship: MutableCombatant, dt: number): void {
  updateShipBoost(ship, combatFlightAuthority(ship), dt);
}
