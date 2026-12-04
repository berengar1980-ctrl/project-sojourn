import { clamp } from '../../core/numeric-geometry';
export { stableHash as hash } from '../../core/stable-hash';

export function clamp01(value: number): number {
  return clamp(value, 0, 1);
}

import type { ShipWeaponFamily } from '../../core/ship-types';

/** Fit weapon contact flashes to the projected target, not fixed screen pixels. */
export function weaponImpactView(
  shipHeightPx: number,
  family: ShipWeaponFamily,
  shielded: boolean
): { readonly radius: number; readonly scale: number } {
  const extent: Record<ShipWeaponFamily, number> = {
    pulse_laser: 18,
    front_repeater: 12,
    flux_projector: 14,
    plasma_battery: 19,
    guided_missile: 16,
    ion_laser: 16,
    ion_cannon: 14,
    autocannon: 30,
    railgun: 22,
    he_missile: 22,
  };
  // A shield flare must never obscure the larger, canonical shield reaction.
  const radius = Math.max(0, shipHeightPx) * (shielded ? 0.24 : 0.38);
  return { radius, scale: radius / extent[family] };
}
