import { addHullScar } from './combat-hull-scars';
import { absorbDamage } from '../../core/layered-damage';
import { isSecurityDrone } from '../../core/security-drone';
import type { MutableCombatant, StrategicCombatRuntime } from './strategic-combat-types';
import { shipContact } from './combat-ship-contact-geometry';
import { directionalHullDamage } from './strategic-combat-damage';
import {
  captureRamVisuals,
  emitRamContactSpark,
  flashCombatShipContact,
} from './combat-ram-visual-events';

function ramExposure(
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

/** Apply one impact impulse, not continuous damage while hulls remain entangled. */
export function applyCombatRamImpact(
  runtime: StrategicCombatRuntime,
  claimImpact?: (firstId: string, secondId: string) => boolean,
  visualElapsed = runtime.elapsedSeconds
): number {
  const { attacker, defender } = runtime;
  const { distance, required, normal } = shipContact(attacker, defender);
  if (distance > required || runtime.elapsedSeconds - (runtime.lastRamImpactAt ?? -100) < 0.9)
    return 0;
  const nx = normal.x;
  const ny = normal.y;
  const closing =
    (attacker.velocity.x - defender.velocity.x) * nx +
    (attacker.velocity.y - defender.velocity.y) * ny;
  if (closing <= 0 || claimImpact?.(attacker.setup.id, defender.setup.id) === false) return 0;
  runtime.lastRamImpactAt = runtime.elapsedSeconds;
  const visual = captureRamVisuals(runtime, visualElapsed);
  // A physical hit completes the approach. The AI must choose a fresh pass
  // rather than keep boosting into the same overlapping pair of hulls.
  for (const ship of [attacker, defender]) {
    if (ship.ramApproach) {
      ship.ramCooldownSeconds = ship.setup?.weapons?.some((part) => part.weapon) ? 35 : 12;
    }
    delete ship.ramApproach;
  }
  // Monotonic kinetic damage: boost speed always matters, with diminishing returns.
  const energy = Math.max(0, closing - 35) ** 2;
  const damage = closing < 35 ? 0.2 : 0.2 + 90 * (1 - Math.exp(-energy / 30000));
  const firstDamage = damage * ramExposure(attacker, nx, ny);
  const secondDamage = damage * ramExposure(defender, -nx, -ny);
  flashCombatShipContact(attacker, defender, normal, closing, firstDamage, secondDamage);
  for (const [ship, impact, contactX, contactY] of [
    [attacker, firstDamage, nx, ny],
    [defender, secondDamage, -nx, -ny],
  ] as const) {
    const { remaining, overflow } = absorbDamage(ship.shieldHp, impact);
    ship.shieldHp = remaining;
    const armorAdjusted = directionalHullDamage(
      ship,
      overflow,
      ship === attacker ? defender.position : attacker.position
    );
    const before = ship.hullHp;
    ship.hullHp = Math.max(0, before - armorAdjusted);
    addHullScar(
      ship,
      { x: ship.position.x + contactX * 28, y: ship.position.y + contactY * 28 },
      before - ship.hullHp
    );
    const facing =
      Math.cos(ship.headingRadians) * contactX + Math.sin(ship.headingRadians) * contactY;
    if (!isSecurityDrone(ship.setup?.id) && facing < -0.5 && overflow > 0) {
      ship.subsystems.engine = Math.max(0, ship.subsystems.engine - armorAdjusted * 0.5);
    }
  }
  emitRamContactSpark(runtime, visual, firstDamage, secondDamage);
  runtime.combatLog.push({
    timeSeconds: Number(runtime.elapsedSeconds.toFixed(2)),
    side: 'system',
    event: 'impact',
    detail:
      'Rumpfkontakt · Annäherung ' +
      closing.toFixed(0) +
      ' m/s · Schaden ' +
      firstDamage.toFixed(1) +
      ' / ' +
      secondDamage.toFixed(1),
  });
  return damage;
}
