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

function contactLength(
  ship: ContactShip,
  definition: ReturnType<typeof getShipDefinition>
): number {
  const configuredLength = ship.setup?.nominalLengthMeters ?? definition?.nominalLengthMeters;
  if (configuredLength !== undefined && Number.isFinite(configuredLength) && configuredLength > 0) {
    return configuredLength;
  }
  const nominal = /([0-9]+(?:\.[0-9]+)?)m\b/i.exec(ship.setup?.shipId ?? '');
  return nominal ? Number(nominal[1]) : 60;
}

function contactGeometry(
  ship: ContactShip,
  length: number,
  registered: ReturnType<typeof getShipDefinition>,
  tacticalHull: boolean
): ShieldWorldGeometry {
  const registeredGeometry = registered ? shipShieldGeometry(registered) : undefined;
  const shield: ShieldWorldGeometry = ship.hullShieldGeometry ??
    ship.setup?.shieldGeometry ??
    (tacticalHull ? undefined : registeredGeometry) ?? {
      centerOffset: { x: 0, y: 0 },
      radiusX: length * 0.5,
      radiusY: length * 0.34,
    };
  const hull = shield.hull ?? registeredGeometry?.hull;
  return hull ? { ...shield, hull } : shield;
}

/** Resolve the same calibrated hull for ship pairs, rocks and collision mass. */
export function resolveCombatContactProfile(ship: ContactShip, tacticalHull = false) {
  const registered = ship.setup?.shipId ? getShipDefinition(ship.setup.shipId) : null;
  const length = contactLength(ship, tacticalHull ? null : registered);
  const geometry = contactGeometry(ship, length, registered, tacticalHull);
  return { length, geometry };
}

function contactEnvelope(ship: ContactShip, tacticalHull: boolean): OrientedContactEnvelope {
  const shieldActive = !tacticalHull && activeShield(ship);
  const { length, geometry } = resolveCombatContactProfile(ship, tacticalHull);
  const heading = ship.headingRadians ?? 0;
  return shipContactEnvelope(ship.position, heading, length, geometry, shieldActive);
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
