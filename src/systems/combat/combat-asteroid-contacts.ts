import { applyShieldHit } from '../shields/shield-service';
import { asteroidCollisionDamage } from '../../core/asteroid-collision-damage';
import type { LocalAsteroid } from '../../core/local-space-types';
import { resolveShieldCollisions } from '../local-space/local-space-collision';
import {
  nativeCombatAsteroids,
  syncCombatAsteroidMotion,
  syncCombatBlockers,
} from './combat-asteroid-motion';
import { addHullScar } from './combat-hull-scars';
import { directionalHullDamage } from './strategic-combat-damage';
import type { MutableCombatant, StrategicCombatArenaOptions } from './strategic-combat-types';
import { shipContactMassProperties } from '../../core/ship-contact-mass';
import { resolveCombatContactProfile } from './combat-ship-contact-geometry';
import type { AsteroidImpactClaim } from './field-contact-authority';
import { shipPhysicalContactGeometry } from '../../core/ship-contact-geometry';

/** Geometry-only solid blockers have no mobile body. Use the same contact
 * solver with an immovable mass, not a second obstacle response. Ship IDs
 * belong to the separate, already claimed ship-pair phase. */
function fixedArenaBodies(arena: StrategicCombatArenaOptions): LocalAsteroid[] {
  const nativeIds = new Set((arena.asteroids ?? []).map((body) => body.id));
  return (arena.obstacles ?? [])
    .filter(
      (obstacle) =>
        !nativeIds.has(obstacle.id) &&
        !obstacle.id.startsWith('ship:') &&
        !arena.fieldWorld?.removedIds.has(obstacle.id)
    )
    .map((obstacle) => ({
      id: obstacle.id,
      kind: 'resource',
      routeBlocking: true,
      position: { ...obstacle.position },
      radius: obstacle.radius,
      rotation: 0,
      physics: {
        mass: 1e30,
        centerOfMassOffset: { x: 0, y: 0 },
        velocity: { ...(obstacle.velocity ?? { x: 0, y: 0 }) },
        angularVelocity: 0,
        momentOfInertia: 1e30,
      },
      deposits: [],
      scanLevel: 'unscanned',
    }));
}

export function resolveCombatAsteroidContacts(
  ship: MutableCombatant,
  arena: StrategicCombatArenaOptions,
  claimImpact?: AsteroidImpactClaim
): void {
  if (!arena.asteroids?.length && !arena.obstacles?.length) return;
  const geometry = ship.setup.shieldGeometry;
  const { length, geometry: contactShield } = resolveCombatContactProfile(ship);
  const shape = shipPhysicalContactGeometry(length, contactShield, ship.shieldHp > 0);
  const reach = length + Math.max(shape.radiusX, shape.radiusY);
  const nearby = (a: {
    position: { x: number; y: number };
    radius: number;
    collisionRadius?: number;
  }) => {
    const limit = reach + Math.max(a.radius, a.collisionRadius ?? 0);
    return (
      Math.abs(a.position.x - ship.position.x) <= limit &&
      Math.abs(a.position.y - ship.position.y) <= limit
    );
  };
  if (!arena.asteroids?.some(nearby) && !arena.obstacles?.some(nearby)) return;
  const native = nativeCombatAsteroids(arena);
  const hits = resolveShieldCollisions(
    ship,
    ship.velocity,
    [...native, ...fixedArenaBodies(arena)],
    shape,
    shipContactMassProperties(length, contactShield).mass,
    undefined,
    claimImpact ? (asteroid) => claimImpact(ship.setup.id, asteroid.id) : undefined
  );
  native.forEach((body, index) => syncCombatAsteroidMotion(arena.asteroids![index]!, body));
  syncCombatBlockers(arena);
  for (const hit of hits) {
    const damage =
      asteroidCollisionDamage(hit.impactSpeed, hit.asteroidMassRatio ?? 1) /
      Math.max(0.01, geometry?.modifier ?? 1);
    if (damage <= 0) continue;
    const before = ship.hullHp;
    if (ship.shieldHp <= 0) {
      ship.hullHp = Math.max(0, ship.hullHp - directionalHullDamage(ship, damage, hit.point));
      addHullScar(ship, hit.point, before - ship.hullHp);
      continue;
    }
    const effect = applyShieldHit(
      { maxHp: Math.max(1, ship.shieldMaxHp), modifier: 1, currentHp: ship.shieldHp },
      {
        source: 'asteroid',
        point: hit.point,
        normal: hit.normal,
        surfaceAnchor: hit.surfaceAnchor,
        directDamage: damage,
      },
      Math.floor((ship.shieldImpacts.length + 1) * 100000 + hit.impactSpeed * 100)
    );
    ship.shieldHp -= effect.absorbedDamage;
    ship.hullHp = Math.max(
      0,
      ship.hullHp - directionalHullDamage(ship, effect.overflowDamage, hit.point)
    );
    addHullScar(ship, hit.point, before - ship.hullHp);
    ship.shieldImpacts.push(effect.impact);
  }
}
