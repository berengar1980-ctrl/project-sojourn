import type { ShipWeaponFamily } from '../../core/ship-types';
import { WEAPON_VISUALS } from '../../core/weapon-visual-profiles';
import { VISION_PULSE_SECONDS, VISION_ION_LASER_SECONDS } from '../../core/combat-visual-timings';
import { autocannonTracers, type WeaponFxPoint } from './combat-weapon-fx-renderer';
import { labBeam, labProjectile, labAutocannonRound, labImpact } from './combat-weapon-lab03';
export { drawVisionFrontRepeater } from './combat-weapon-fx-renderer';

export function drawVisionPulseLaser(
  ctx: CanvasRenderingContext2D,
  from: WeaponFxPoint,
  to: WeaponFxPoint,
  ageSeconds: number,
  scale = 1
): void {
  labBeam(
    ctx,
    'pulse_laser',
    from,
    to,
    ageSeconds,
    VISION_PULSE_SECONDS,
    WEAPON_VISUALS.pulse_laser.impactDelaySeconds,
    scale
  );
}
export function drawVisionIonLaser(
  ctx: CanvasRenderingContext2D,
  from: WeaponFxPoint,
  to: WeaponFxPoint,
  ageSeconds: number,
  _seed: number,
  scale = 1
): void {
  labBeam(
    ctx,
    'ion_laser',
    from,
    to,
    ageSeconds,
    VISION_ION_LASER_SECONDS,
    WEAPON_VISUALS.ion_laser.impactDelaySeconds,
    scale
  );
}
export function drawVisionProjectile(
  ctx: CanvasRenderingContext2D,
  family: ShipWeaponFamily,
  point: WeaponFxPoint,
  direction: WeaponFxPoint,
  elapsedSeconds: number,
  _seed: number,
  scale = 1,
  progress = 0,
  travelledPixels?: number
): boolean {
  if (family !== 'plasma_battery' && family !== 'guided_missile' && family !== 'he_missile')
    return false;
  labProjectile(ctx, family, point, direction, elapsedSeconds, scale, progress, travelledPixels);
  return true;
}
export function drawVisionAutocannon(
  ctx: CanvasRenderingContext2D,
  from: WeaponFxPoint,
  to: WeaponFxPoint,
  ageSeconds: number,
  flightSeconds: number
): void {
  for (const tracer of autocannonTracers(ageSeconds, flightSeconds))
    labAutocannonRound(ctx, from, to, tracer.progress, tracer.index);
}
export function drawVisionWeaponImpact(
  ctx: CanvasRenderingContext2D,
  family: ShipWeaponFamily,
  point: WeaponFxPoint,
  ageSeconds: number,
  _seed: number,
  shield: boolean,
  shipHeightPx?: number,
  angle?: number
): void {
  labImpact(ctx, family, point, ageSeconds, shield, shipHeightPx, angle);
}
