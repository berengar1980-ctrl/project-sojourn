import {
  combatHullRadii,
  orientedEnvelopeContact,
  type OrientedContactEnvelope,
  type ShieldWorldGeometry,
} from '../../core/ship-contact-geometry';
import type { MutableCombatant } from './strategic-combat-types';

interface ContactShip {
  readonly position: { readonly x: number; readonly y: number };
  readonly headingRadians?: number;
  readonly hullShieldGeometry?: ShieldWorldGeometry;
  readonly setup?: Pick<
    MutableCombatant['setup'],
    'shipId' | 'shieldGeometry' | 'nominalLengthMeters'
  >;
}

export interface ShipContact {
  readonly distance: number;
  readonly required: number;
  readonly normal: { readonly x: number; readonly y: number };
}

/**
 * Physical hull contact is NOT the tactical avoidance distance or the nominal
 * shield visual. Approximate the solid hull by an oriented ellipse just INSIDE
 * the configured shield envelope. A full sprite/mesh polygon can replace this
 * single geometry provider later without editing flight, ram and collision AI.
 */
function hullEnvelope(ship: ContactShip): OrientedContactEnvelope {
  const nominal = /([0-9]+(?:\.[0-9]+)?)m\b/i.exec(ship.setup?.shipId ?? '');
  const configuredLength = ship.setup?.nominalLengthMeters;
  const length =
    configuredLength !== undefined && Number.isFinite(configuredLength) && configuredLength > 0
      ? configuredLength
      : nominal
        ? Number(nominal[1])
        : 60;
  const { radiusX, radiusY } = combatHullRadii(
    length,
    ship.hullShieldGeometry ?? ship.setup?.shieldGeometry
  );
  return { center: ship.position, headingRadians: ship.headingRadians ?? 0, radiusX, radiusY };
}

/** One contact threshold shared by physical response, ram damage and steering. */
export function shipContact(first: ContactShip, second: ContactShip): ShipContact {
  const { distance, normal, required } = orientedEnvelopeContact(
    hullEnvelope(first),
    hullEnvelope(second)
  );
  return { distance, normal, required };
}
