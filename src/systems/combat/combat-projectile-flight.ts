import { missileFlightProfile, missileTravel } from '../../core/missile-flight-profile';
import type { ShipWeaponFamily } from '../../core/ship-types';
import type { MutableProjectile, CombatProjectileKind } from './strategic-combat-types';

export function projectileLaunchFlight(
  kind: CombatProjectileKind,
  family: ShipWeaponFamily,
  speed: number,
  range: number
): Pick<MutableProjectile, 'speed' | 'ttlSeconds' | 'missileAgeSeconds'> {
  if (kind !== 'missile') return { speed, ttlSeconds: Math.max(0.4, range / speed + 0.8) };
  const profile = missileFlightProfile(family);
  return {
    speed: profile.cruiseSpeed,
    missileAgeSeconds: 0,
    ttlSeconds:
      range / profile.cruiseSpeed + profile.ignitionSeconds + profile.accelerationSeconds + 1.5,
  };
}

/** Preserve old in-flight saves without a launch clock as already ignited. */
export function advanceProjectileDistance(projectile: MutableProjectile, delta: number): number {
  if (projectile.kind !== 'missile' || projectile.missileAgeSeconds === undefined) {
    return projectile.speed * delta;
  }
  const age = projectile.missileAgeSeconds;
  projectile.missileAgeSeconds += delta;
  return (
    missileTravel(projectile.family, projectile.missileAgeSeconds, projectile.speed) -
    missileTravel(projectile.family, age, projectile.speed)
  );
}
