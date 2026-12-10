import type { MutableCombatant } from './strategic-combat-types';
import { shipContact } from './combat-ship-contact-geometry';
import { resolveTranslationalPairContact } from '../../core/contact-impulse';
import { shipContactMassProperties } from '../../core/ship-contact-mass';
import { getShipDefinition } from '../ships';
import { flashCombatShipContact } from './combat-ram-visual-events';
import { shipShieldGeometry, SHIP_PAIR_CONTACT_SLOP } from '../../core/ship-contact-geometry';

export function combatShipMass(combatant: MutableCombatant): number {
  const definition = getShipDefinition(combatant.setup.shipId);
  const nominalLength =
    combatant.setup.nominalLengthMeters ?? definition?.nominalLengthMeters ?? 60;
  const geometry =
    combatant.setup.shieldGeometry ?? (definition ? shipShieldGeometry(definition) : undefined);
  const hull = geometry?.hull ?? (definition ? shipShieldGeometry(definition).hull : undefined);
  return shipContactMassProperties(
    nominalLength,
    geometry && hull ? { ...geometry, hull } : geometry
  ).mass;
}

export function resolveCombatantCollision(
  first: MutableCombatant,
  second: MutableCombatant,
  claim?: (firstId: string, secondId: string) => boolean,
  contact = shipContact(first, second),
  flashOnly = false
): boolean {
  const { distance, required, normal } = contact;
  if (distance >= required || claim?.(first.setup.id, second.setup.id) === false) return false;
  const overlap = required - distance + SHIP_PAIR_CONTACT_SLOP;
  if (flashOnly) {
    const closing =
      (first.velocity.x - second.velocity.x) * normal.x +
      (first.velocity.y - second.velocity.y) * normal.y;
    flashCombatShipContact(first, second, normal, closing);
  }
  const firstBody = {
    position: first.position,
    velocity: first.velocity,
    mass: combatShipMass(first),
  };
  const secondBody = {
    position: second.position,
    velocity: second.velocity,
    mass: combatShipMass(second),
  };
  resolveTranslationalPairContact(firstBody, secondBody, normal, overlap);
  return true;
}
