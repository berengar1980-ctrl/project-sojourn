import {
  orientedEnvelopeContact,
  shipContactEnvelope,
  shipShieldGeometry,
  type OrientedContactEnvelope,
  type ShieldWorldGeometry,
} from '../../core/ship-contact-geometry';
import type { MutableCombatant } from './strategic-combat-types';
import { getShipDefinition } from '../ships';

interface ContactShip {
  readonly position: { readonly x: number; readonly y: number };
  readonly headingRadians?: number;
  readonly shieldHp?: number;
  readonly shieldActive?: boolean;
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

function activeShield(ship: ContactShip): boolean {
  return ship.shieldActive ?? (ship.shieldHp ?? 0) > 0;
}

function contactEnvelope(ship: ContactShip, tacticalHull: boolean): OrientedContactEnvelope {
  const shieldActive = !tacticalHull && activeShield(ship);
  const definition =
    !tacticalHull && ship.setup?.shipId ? getShipDefinition(ship.setup.shipId) : undefined;
  const nominal = /([0-9]+(?:\.[0-9]+)?)m\b/i.exec(ship.setup?.shipId ?? '');
  const configuredLength = ship.setup?.nominalLengthMeters ?? definition?.nominalLengthMeters;
  const length =
    configuredLength !== undefined && Number.isFinite(configuredLength) && configuredLength > 0
      ? configuredLength
      : nominal
        ? Number(nominal[1])
        : 60;
  const shield = ship.hullShieldGeometry ??
    ship.setup?.shieldGeometry ??
    (definition ? shipShieldGeometry(definition) : undefined) ?? {
      centerOffset: { x: 0, y: 0 },
      radiusX: length * 0.5,
      radiusY: length * 0.34,
    };
  const registered = ship.setup?.shipId ? getShipDefinition(ship.setup.shipId) : undefined;
  const hull = ('hull' in shield ? shield.hull as ShieldWorldGeometry['hull'] : undefined) ?? (registered ? shipShieldGeometry(registered).hull : undefined);
  return shipContactEnvelope(ship.position, ship.headingRadians ?? 0, length, hull ? { ...shield, hull } : shield, shieldActive);
}

/** Physical contact by default; tactical avoidance may request the legacy hull envelope. */
export function shipContact(
  first: ContactShip,
  second: ContactShip,
  tacticalHull = false
): ShipContact {
  const { distance, normal, required } = orientedEnvelopeContact(
    contactEnvelope(first, tacticalHull),
    contactEnvelope(second, tacticalHull)
  );
  return { distance, normal, required };
}
