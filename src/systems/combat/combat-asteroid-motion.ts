import { usesNaturalCombatContour } from './combat-visible-collider';
import type { LocalAsteroid } from '../../core/local-space-types';
import { integrateAsteroids } from '../local-space/local-space-physics';
import { resolveAsteroidCollisions } from '../local-space/local-space-collision';
import type { CombatVisualAsteroid, StrategicCombatArenaOptions } from './strategic-combat-types';

// A field adapter can attach the original LocalAsteroid instead of making a
// second physical body. This association is runtime-only and never serialized.
const fieldBodies = new WeakMap<CombatVisualAsteroid, LocalAsteroid>();

export function bindFieldCombatBody(
  visual: CombatVisualAsteroid,
  body: LocalAsteroid
): CombatVisualAsteroid {
  if (visual.id !== body.id) throw new Error('Field combat body identity mismatch');
  fieldBodies.set(visual, body);
  return visual;
}

function combatPhysicalBodyRadius(asteroid: CombatVisualAsteroid): number {
  const salvage =
    asteroid.containerVariant ||
    asteroid.debrisVariant ||
    asteroid.sectionVariant ||
    asteroid.combatWreckVariant;
  return salvage ? (asteroid.collisionRadius ?? asteroid.radius) : asteroid.radius;
}

export function nativeCombatAsteroids(arena: StrategicCombatArenaOptions): LocalAsteroid[] {
  return (arena.asteroids ?? []).map((asteroid) => {
    const fieldBody = fieldBodies.get(asteroid);
    if (fieldBody) return fieldBody;
    const physics = asteroid.physics ?? {
      mass: Math.max(
        1,
        Math.PI * asteroid.radius ** 2 * (asteroid.kind === 'resource' ? 5.8 : 16.5)
      ),
      centerOfMassOffset: { x: 0, y: 0 },
      velocity: asteroid.velocity,
      angularVelocity: asteroid.angularVelocity ?? 0,
      momentOfInertia: Math.max(
        1,
        0.5 *
          Math.PI *
          asteroid.radius ** 2 *
          (asteroid.kind === 'resource' ? 5.8 : 16.5) *
          asteroid.radius ** 2
      ),
    };
    return {
      id: asteroid.id,
      kind: asteroid.kind,
      routeBlocking: asteroid.routeBlocking ?? asteroid.kind === 'resource',
      position: asteroid.position,
      radius: combatPhysicalBodyRadius(asteroid),
      ...(asteroid.collisionRadius !== undefined
        ? { collisionRadius: asteroid.collisionRadius }
        : {}),
      ...(usesNaturalCombatContour(asteroid) ? { contactGeometry: 'silhouette' as const } : {}),
      rotation: asteroid.rotation ?? 0,
      physics: { ...physics, velocity: { ...physics.velocity } },
      deposits: [],
      scanLevel: 'unscanned',
    } satisfies LocalAsteroid;
  });
}

/** Publish live physical state without losing rotation on legacy or salvage bodies. */
export function syncCombatAsteroidMotion(
  visual: CombatVisualAsteroid,
  body: LocalAsteroid,
  arena?: StrategicCombatArenaOptions
): void {
  Object.assign(visual.position, body.position);
  Object.assign(visual.velocity, body.physics.velocity);
  Object.assign(visual, { angularVelocity: body.physics.angularVelocity });
  visual.rotation = body.rotation;
  if (visual.physics) {
    Object.assign(visual.physics.velocity, body.physics.velocity);
    visual.physics.angularVelocity = body.physics.angularVelocity;
  }
  if (visual.spin3d) Object.assign(visual.spin3d, { z: body.physics.angularVelocity });
  for (const obstacle of arena?.obstacles ?? []) {
    if (obstacle.id === body.id) Object.assign(obstacle.position, body.position);
  }
}

/** The campaign's physics integrator and rock-to-rock collision solver. */
export function advanceCombatAsteroids(arena: StrategicCombatArenaOptions, dt: number): void {
  const source = arena.asteroids ?? [];
  if (!source.length) return;
  const native = nativeCombatAsteroids(arena);
  integrateAsteroids(native, dt, arena.width, arena.height);
  resolveAsteroidCollisions(native);
  native.forEach((body, index) => {
    const visual = source[index] as CombatVisualAsteroid;
    syncCombatAsteroidMotion(visual, body, arena);
    if (visual.rotation3d) {
      visual.rotation3d.x = (visual.rotation3d.x + (visual.spin3d?.x ?? 0) * dt) % (Math.PI * 2);
      visual.rotation3d.y = (visual.rotation3d.y + (visual.spin3d?.y ?? 0) * dt) % (Math.PI * 2);
      visual.rotation3d.z = body.rotation;
    }
  });
}
