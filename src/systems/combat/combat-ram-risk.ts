import { isSecurityDrone } from '../../core/security-drone';
import type { MutableCombatant } from './strategic-combat-types';

export function ramExposure(
  ship: MutableCombatant,
  contactDirectionX: number,
  contactDirectionY: number
): number {
  if (isSecurityDrone(ship.setup?.id)) return 1;
  const heading = ship.headingRadians;
  const facing = Math.cos(heading) * contactDirectionX + Math.sin(heading) * contactDirectionY;
  // A true side contact takes 50% more impact damage than before.
  const normal = facing >= 0 ? 1.3 - 0.6 * facing : 1.3 - 0.3 * facing;
  return Math.abs(facing) <= 0.45 ? normal * 1.5 : normal;
}

export function ramKineticDamage(closing: number): number {
  const energy = Math.max(0, closing - 35) ** 2;
  return closing < 35 ? 0.2 : 0.2 + 90 * (1 - Math.exp(-energy / 30000));
}

/** Estimate shield overflow for a planned protected-bow-to-broadside impact. */
export function estimateRamExchange(
  attacker: MutableCombatant,
  defender: MutableCombatant,
  bowArmor: number
): { ownCost: number; enemyCost: number } {
  const speed = Math.max(80, attacker.setup.combatSpeed ?? 120);
  const base = ramKineticDamage(speed);
  const sourceExposure = isSecurityDrone(attacker.setup?.id) ? 1 : 0.7;
  const ownCost = Math.max(0, base * sourceExposure - attacker.shieldHp) * (1 - bowArmor);
  const sideArmor = Math.min(
    defender.setup?.armor?.port ?? 0,
    defender.setup?.armor?.starboard ?? 0
  );
  const targetExposure = isSecurityDrone(defender.setup?.id) ? 1 : 1.95;
  const enemyCost = Math.max(0, base * targetExposure - defender.shieldHp) * (1 - sideArmor);
  return { ownCost, enemyCost };
}
