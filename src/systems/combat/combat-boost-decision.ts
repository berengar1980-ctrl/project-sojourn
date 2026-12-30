import type { MutableCombatant } from './strategic-combat-types';
import { weaponInArc } from './combat-weapon-geometry';
import { BOOST_DURATION_SECONDS } from '../../core/ship-flight-physics';

/** Ready guns with a real firing line, not merely installed weapon slots. */
function canFireSoon(ship: MutableCombatant, enemy: MutableCombatant, range: number): boolean {
  return ship.setup.weapons.some((component, index) => {
    const gun = component.weapon;
    return (
      gun !== undefined &&
      (ship.cooldowns[index] ?? 0) <= 0.75 &&
      range <= gun.rangeMeters &&
      weaponInArc(ship, enemy.position, index, gun)
    );
  });
}

function primaryWeaponCooling(ship: MutableCombatant, enemy: MutableCombatant): boolean {
  const shielded = enemy.shieldHp > 0;
  let maxDamage = 0;
  let remaining = 0;
  for (let index = 0; index < ship.setup.weapons.length; index += 1) {
    const gun = ship.setup.weapons[index]?.weapon;
    if (!gun) continue;
    const damage = shielded
      ? (gun.combatShieldDamage ?? gun.shieldDamage)
      : (gun.combatHullDamage ?? gun.hullDamage);
    if (damage <= maxDamage) continue;
    maxDamage = damage;
    remaining = ship.cooldowns[index] ?? 0;
  }
  return maxDamage > 0 && remaining >= 1.5;
}

/** Reserve finite boost for a real tactical advantage instead of opening rushes. */
export function usefulCombatBoost(
  ship: MutableCombatant,
  enemy: MutableCombatant,
  range: number,
  desiredRange: number,
  deliberateRam: boolean,
  targetSpeedFactor: number
): boolean {
  if (ship.tactic === 'flee') return true;
  if (deliberateRam) {
    if (ship.ramApproach?.phase !== 'impact') return false;
    if (ship.boostActive) return true;
    // Keep a finite burst for the last part of the charge. Faster ships can
    // cover more distance, and a partially recharged drive should wait longer.
    const charge = ship.boostSeconds ?? BOOST_DURATION_SECONDS;
    const speed = Math.max(65, ship.setup?.combatSpeed ?? 120);
    const launchRange = Math.min(450, 50 + speed * Math.max(0.6, charge - 1));
    return range <= launchRange;
  }
  if (targetSpeedFactor < 0.7 || ship.subsystems.engine <= 0) return false;
  const ownCanFire = canFireSoon(ship, enemy, range);
  const enemyCanFire = canFireSoon(enemy, ship, range);
  const ranges = ship.setup.weapons.map((part) => part.weapon?.rangeMeters ?? 0);
  const maxRange = Math.max(0, ...ranges);
  const needsToClose = range > desiredRange * 1.2;
  const needsToExtend = range < Math.max(160, desiredRange * 0.6);
  const needsPosition = needsToClose || needsToExtend;
  // A cooling primary can justify repositioning even while backup turrets fire.
  if (needsPosition && primaryWeaponCooling(ship, enemy)) {
    return enemyCanFire || !ownCanFire;
  }
  if (ownCanFire) return false;
  // Under hostile fire while outranged: close the gap to the first legal shot.
  return enemyCanFire && range > maxRange && maxRange > 0;
}
