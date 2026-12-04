import type { ShipWeaponFamily } from './ship-types';

interface MissileFlightProfile {
  readonly ejectSpeed: number;
  readonly ignitionSeconds: number;
  readonly accelerationSeconds: number;
  readonly cruiseSpeed: number;
}

/** Physical launch phases in simulation seconds and world metres. */
export function missileFlightProfile(family: ShipWeaponFamily): MissileFlightProfile {
  return family === 'he_missile'
    ? { ejectSpeed: 38, ignitionSeconds: 0.55, accelerationSeconds: 0.85, cruiseSpeed: 205 }
    : { ejectSpeed: 45, ignitionSeconds: 0.45, accelerationSeconds: 0.65, cruiseSpeed: 245 };
}

export function missileThrust(family: ShipWeaponFamily, age: number): number {
  const profile = missileFlightProfile(family);
  return Math.max(0, Math.min(1, (age - profile.ignitionSeconds) / profile.accelerationSeconds));
}

/** Integral of the ejection, linear acceleration and cruise speed curve. */
export function missileTravel(family: ShipWeaponFamily, age: number, cruiseSpeed: number): number {
  const profile = missileFlightProfile(family);
  const time = Math.max(0, age);
  const eject = Math.min(time, profile.ignitionSeconds);
  const powered = Math.max(0, time - profile.ignitionSeconds);
  const ramp = Math.min(powered, profile.accelerationSeconds);
  const acceleration = (cruiseSpeed - profile.ejectSpeed) / profile.accelerationSeconds;
  return (
    profile.ejectSpeed * (eject + ramp) +
    (acceleration * ramp * ramp) / 2 +
    cruiseSpeed * (powered - ramp)
  );
}
