import { shipAssetMetersPerPixel } from '../../core/ship-asset-scale';
import type { ShipMineDefinition } from '../../core/combat-types';
import type { ShipDefinition } from '../../core/ship-types';
import { fitsWeaponHardpoint, getShipComponent } from '../ships';

/** Shared weapon slot resolution for the duel, campaign player and NPC ships. */
export function combatEquippedWeapons(ship: ShipDefinition, weaponIds: readonly string[]) {
  return weaponIds.flatMap((id, slotIndex) => {
    const component = getShipComponent('weapon', id);
    return component?.weapon && fitsWeaponHardpoint(ship, slotIndex, component.weapon)
      ? [{ component, slotIndex }]
      : [];
  });
}

export const MINES_PER_SLOT = 2;

/** Each installed module supplies the same ammunition in every combat mode. */
export function combatEquippedMines(mineIds: readonly string[]): ShipMineDefinition[] {
  return mineIds.flatMap((id) => {
    const mine = getShipComponent('mine', id)?.mine;
    return mine ? Array.from({ length: MINES_PER_SLOT }, () => mine) : [];
  });
}

/** Convert sprite hardpoints to world-space mounts once for every combat mode. */
export function combatWeaponMounts(
  ship: ShipDefinition,
  equipped: readonly { readonly slotIndex: number }[]
) {
  const points = ship.sprite.hardpoints;
  const scale = shipAssetMetersPerPixel(points, ship.nominalLengthMeters);
  return equipped.flatMap((entry, slotIndex) => {
    const mount = points.weaponMounts?.find((point) => point.slotIndex === entry.slotIndex);
    return mount
      ? [
          {
            slotIndex,
            x: (mount.x - points.pivot.x) * scale,
            y: (mount.y - points.pivot.y) * scale,
            facing: mount.facing,
            ...(mount.arcDegrees !== undefined ? { arcDegrees: mount.arcDegrees } : {}),
            ...(mount.allowedMounts ? { allowedMounts: mount.allowedMounts } : {}),
            ...(mount.allowedFamilies ? { allowedFamilies: mount.allowedFamilies } : {}),
          },
        ]
      : [];
  });
}
