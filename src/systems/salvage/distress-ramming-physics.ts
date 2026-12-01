import type { WorldPoint } from '../../core/world-types';
import { circularContactMass } from '../../core/ship-contact-mass';
import { contactAxis } from '../../core/field-geometry';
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

export function advanceDistressRamming(
  state: DistressRammingState,
  player: TranslationalContactBody,
  wreck: WorldPoint,
  playerRadius: number,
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
  const { distance, normal } = contactAxis(
    position.x - player.position.x,
    position.y - player.position.y
  );
  const closingSpeed =
    (player.velocity.x - velocity.x) * normal.x + (player.velocity.y - velocity.y) * normal.y;
  const overlap = playerRadius + wreckRadius - distance;
  const impact = overlap > 0 && closingSpeed > 2 && state.cooldown <= 0;
  if (overlap > 0) {
    // The effect cooldown never disables physical contact or reciprocal momentum.
    resolveTranslationalPairContact(
      player,
      { position, velocity, mass: circularContactMass(wreckRadius) },
      normal,
      overlap + 0.5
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
            x: player.position.x + normal.x * playerRadius,
            y: player.position.y + normal.y * playerRadius,
          }
        : state.impactPoint,
    },
  };
}
