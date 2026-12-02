import type { MutableCombatant } from './strategic-combat-types';
import { shipContact } from './combat-ship-contact-geometry';
import { resolveTranslationalPairContact } from '../../core/contact-impulse';
import { shipContactMassProperties } from '../../core/ship-contact-mass';
import { getShipDefinition } from '../ships';
import { shipShieldGeometry, SHIP_PAIR_CONTACT_SLOP } from '../../core/ship-contact-geometry';

export function combatShipMass(combatant: MutableCombatant): number {
  const definition = getShipDefinition(combatant.setup.shipId);
  const nominalLength =
    combatant.setup.nominalLengthMeters ?? definition?.nominalLengthMeters ?? 60;
  const geometry =
    combatant.setup.shieldGeometry ?? (definition ? shipShieldGeometry(definition) : undefined);
  return shipContactMassProperties(nominalLength, geometry).mass;
}

export function resolveCombatantCollision(
  first: MutableCombatant,
  second: MutableCombatant,
  claim?: (firstId: string, secondId: string) => boolean,
  contact = shipContact(first, second)
): boolean {
  const { distance, required, normal } = contact;
  if (distance >= required || claim?.(first.setup.id, second.setup.id) === false) return false;
  const overlap = required - distance + SHIP_PAIR_CONTACT_SLOP;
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
