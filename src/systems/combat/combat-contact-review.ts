import type {
  MutableCombatant,
  StrategicCombatRuntime,
  StrategicCombatSide,
} from './strategic-combat-types';
import { shipContact } from './combat-ship-contact-geometry';
import { predictsClosingContact } from '../../core/field-geometry';

export function collisionThreat(first: MutableCombatant, second: MutableCombatant): boolean {
  const dx = second.position.x - first.position.x;
  const dy = second.position.y - first.position.y;
  const vx = second.velocity.x - first.velocity.x;
  const vy = second.velocity.y - first.velocity.y;
  const contact = shipContact(first, second, true);
  // Preserve the Main tactical hull warning, independently of active shield contact.
  // Only the shared physical contact solver applies collision forces.
  return predictsClosingContact(dx, dy, vx, vy, contact.required + 34, 4);
}

export function reviewShipContact(
  runtime: StrategicCombatRuntime,
  review: (ship: MutableCombatant, enemy: MutableCombatant, side: StrategicCombatSide) => void,
  drivenSide?: StrategicCombatSide,
  contact = shipContact(runtime.attacker, runtime.defender)
): void {
  // The actual contact at the start of this phase owns the strategy review.
  if (contact.distance > contact.required) return;
  for (const [side, ship, enemy] of [
    ['attacker', runtime.attacker, runtime.defender],
    ['defender', runtime.defender, runtime.attacker],
  ] as const) {
    if (drivenSide && side !== drivenSide) continue;
    // Contact may not bypass the first staggered four-second analysis window.
    if (
      ship.setup?.aiControlled &&
      !ship.strategy &&
      ship.nextStrategyReviewAt > runtime.elapsedSeconds
    )
      continue;
    if (runtime.elapsedSeconds - (ship.lastContactReviewAt ?? -100) < 2) continue;
    ship.lastContactReviewAt = runtime.elapsedSeconds;
    ship.nextStrategyReviewAt = runtime.elapsedSeconds;
    review(ship, enemy, side);
  }
}
