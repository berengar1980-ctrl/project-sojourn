import type { WorldPoint } from '../../core/world-types';
import type { ShipDefinition } from '../../core/ship-types';
import type { SalvageLocalSpaceSnapshot } from '../../core/salvage-types';
import { circularContactMass, shipContactMassProperties } from '../../core/ship-contact-mass';
import {
  orientedEnvelopeContact,
  shipContactEnvelope,
  shipShieldGeometry,
  SHIP_PAIR_CONTACT_SLOP,
  type OrientedContactEnvelope,
} from '../../core/ship-contact-geometry';
import {
  resolveTranslationalPairContact,
  type TranslationalContactBody,
} from '../../core/contact-impulse';

export interface DistressRammingState {
  readonly velocity: WorldPoint;
  readonly cooldown: number;
  readonly impactAge: number;
  readonly impactPoint: WorldPoint | null;
}

export function createDistressRammingState(): DistressRammingState {
  return {
    velocity: { x: 0, y: 0 },
    cooldown: 0,
    impactAge: 2,
    impactPoint: null,
  };
}

interface DistressContactShip extends TranslationalContactBody {
  readonly envelope: OrientedContactEnvelope;
}

/** Adapt the actual player pose and shield state without creating another physics owner. */
export function distressRammingShip(
  definition: ShipDefinition,
  snapshot: Pick<SalvageLocalSpaceSnapshot, 'ship' | 'shield'>
): DistressContactShip {
  const shield = shipShieldGeometry(definition);
  const { ship } = snapshot;
  return {
    position: ship.position,
    velocity: ship.velocity,
    mass: shipContactMassProperties(definition.nominalLengthMeters, shield).mass,
    envelope: shipContactEnvelope(
      ship.position,
      ship.headingRadians,
      definition.nominalLengthMeters,
      shield,
      (snapshot.shield?.currentHp ?? 1) > 0
    ),
  };
}

export function advanceDistressRamming(
  state: DistressRammingState,
  player: DistressContactShip,
  wreck: WorldPoint,
  wreckRadius: number,
  deltaSeconds: number
): { readonly state: DistressRammingState; readonly position: WorldPoint } {
  const dt = Math.max(0, Math.min(0.1, deltaSeconds));
  if (!dt) return { state, position: wreck };
  const velocity = {
    x: state.velocity.x * Math.exp(-0.3 * dt),
    y: state.velocity.y * Math.exp(-0.3 * dt),
  };
  const position = {
    x: wreck.x + velocity.x * dt,
    y: wreck.y + velocity.y * dt,
  };
  const { distance, normal, required, firstRadius } = orientedEnvelopeContact(player.envelope, {
    center: position,
    headingRadians: 0,
    radiusX: wreckRadius,
    radiusY: wreckRadius,
  });
  const closingSpeed =
    (player.velocity.x - velocity.x) * normal.x + (player.velocity.y - velocity.y) * normal.y;
  const overlap = required - distance;
  const impact = overlap > 0 && closingSpeed > 2 && state.cooldown <= 0;
  if (overlap > 0) {
    // The effect cooldown never disables physical contact or reciprocal momentum.
    resolveTranslationalPairContact(
      player,
      { position, velocity, mass: circularContactMass(wreckRadius) },
      normal,
      overlap + SHIP_PAIR_CONTACT_SLOP
    );
  }
  return {
    position,
    state: {
      velocity,
      cooldown: impact ? 0.65 : Math.max(0, state.cooldown - dt),
      impactAge: impact ? 0 : state.impactAge + dt,
      impactPoint: impact
        ? {
            x: player.envelope.center.x + normal.x * firstRadius,
            y: player.envelope.center.y + normal.y * firstRadius,
          }
        : state.impactPoint,
    },
  };
}
