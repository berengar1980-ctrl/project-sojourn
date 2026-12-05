import type { LocalSpaceShipSystems } from './local-space-ship-systems';
import type { LocalAsteroid, LocalShipState } from '../../core/local-space-types';
import type { WorldPoint } from '../../core/world-types';
import {
  resolveShieldCollisions,
  type ShieldCollisionImpact,
  type ShieldWorldGeometry,
} from './local-space-collision';
import { shipContactMassProperties } from '../../core/ship-contact-mass';
import { shipPhysicalContactGeometry } from '../../core/ship-contact-geometry';

/** Shared shield solver for ordinary asteroids and independently simulated salvage wrecks. */
export function resolveLocalWreckContacts(
  ship: LocalShipState,
  velocity: WorldPoint,
  asteroids: readonly LocalAsteroid[],
  additional: readonly LocalAsteroid[],
  shield: ShieldWorldGeometry,
  nominalLengthMeters: number,
  onContact?: () => void,
  onSolidContact?: () => void,
  shieldActive = true
): ShieldCollisionImpact[] {
  const { mass } = shipContactMassProperties(nominalLengthMeters, shield);
  const hits = resolveShieldCollisions(
    ship,
    velocity,
    additional.length ? [...asteroids, ...additional] : asteroids,
    shipPhysicalContactGeometry(nominalLengthMeters, shield, shieldActive),
    mass,
    (body) => {
      if (body.routeBlocking) onSolidContact?.();
    }
  );
  if (
    additional.length &&
    hits.some((hit) => additional.some((body) => body.id === hit.asteroidId))
  ) {
    onContact?.();
  }
  return hits;
}

/** Deliver each resolved contact to the owning ship's existing damage/effect service. */
export function applyFieldShipContacts(
  systems: Pick<LocalSpaceShipSystems, 'snapshot' | 'applyCollision'>,
  ship: LocalShipState,
  velocity: WorldPoint,
  asteroids: readonly LocalAsteroid[],
  additional: readonly LocalAsteroid[],
  shield: ShieldWorldGeometry,
  nominalLengthMeters: number,
  onContact?: () => void,
  onSolidContact?: () => void
): void {
  const impacts = resolveLocalWreckContacts(
    ship,
    velocity,
    asteroids,
    additional,
    shield,
    nominalLengthMeters,
    onContact,
    onSolidContact,
    systems.snapshot().shield.currentHp > 0
  );
  for (const impact of impacts) systems.applyCollision(impact, ship);
}
