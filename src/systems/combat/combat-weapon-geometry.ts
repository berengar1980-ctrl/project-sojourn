import { combatShieldGeometry } from './strategic-combat-damage';
import { isSecurityDrone } from '../../core/security-drone';
import type { ShipWeaponProfile } from '../../core/ship-types';
import type { CombatPoint, MutableCombatant } from './strategic-combat-types';

/** Ship-local gun hardpoints follow rotation, never the camera. */
export function weaponMuzzle(source: MutableCombatant, slot: number): CombatPoint {
  if (isSecurityDrone(source.setup.id)) return { ...source.position };
  const mount = source.setup.weaponMounts?.find((point) => point.slotIndex === slot);
  if (!mount) return { ...source.position };
  const angle = source.headingRadians;
  return {
    x: source.position.x + mount.x * Math.cos(angle) - mount.y * Math.sin(angle),
    y: source.position.y + mount.x * Math.sin(angle) + mount.y * Math.cos(angle),
  };
}

function supportedWeaponMount(
  mount: NonNullable<MutableCombatant['setup']['weaponMounts']>[number] | undefined,
  kind: NonNullable<ShipWeaponProfile['mount']>,
  profile: ShipWeaponProfile
): boolean {
  if (mount?.allowedMounts && !mount.allowedMounts.includes(kind)) return false;
  if (mount?.allowedFamilies && !mount.allowedFamilies.includes(profile.family)) return false;
  return true;
}

export function weaponInArc(
  source: MutableCombatant,
  target: CombatPoint,
  slot: number,
  profile: ShipWeaponProfile
): boolean {
  if (isSecurityDrone(source.setup.id)) return true;
  let kind = profile.mount;
  if (!kind) {
    if (profile.family === 'railgun' || profile.family === 'front_repeater') kind = 'forward';
    else if (['plasma_battery', 'ion_cannon', 'autocannon'].includes(profile.family)) {
      kind = 'broadside';
    } else kind = 'turret';
  }
  const mount = source.setup.weaponMounts?.find((point) => point.slotIndex === slot);
  if (!supportedWeaponMount(mount, kind, profile)) return false;
  const defaultArc = kind === 'forward' ? 60 : kind === 'broadside' ? 90 : 360;
  const weaponArc = profile.arcDegrees ?? defaultArc;
  const degrees = Math.min(weaponArc, mount?.arcDegrees ?? 360);
  if (degrees >= 360) return true;
  const muzzle = weaponMuzzle(source, slot);
  const side = mount?.facing ?? (kind === 'broadside' ? 'port' : 'forward');
  const facing =
    source.headingRadians +
    (side === 'starboard' ? Math.PI / 2 : side === 'port' ? -Math.PI / 2 : 0);
  const bearing = Math.atan2(target.y - muzzle.y, target.x - muzzle.x);
  const delta = Math.atan2(Math.sin(bearing - facing), Math.cos(bearing - facing));
  return Math.abs(delta) <= (degrees * Math.PI) / 360 + 0.000001;
}

export function projectileHullEntry(
  from: CombatPoint,
  next: CombatPoint,
  target: MutableCombatant
): number | null {
  const hitRadius = Math.max(28, Math.min(45, combatShieldGeometry(target).radiusY));
  const dx = next.x - from.x;
  const dy = next.y - from.y;
  const x = from.x - target.position.x;
  const y = from.y - target.position.y;
  const c = x * x + y * y - hitRadius * hitRadius;
  if (c <= 0) return 0;
  const a = dx * dx + dy * dy;
  const halfB = x * dx + y * dy;
  const discriminant = halfB * halfB - a * c;
  if (a <= 0 || discriminant < 0) return null;
  const entry = (-halfB - Math.sqrt(discriminant)) / a;
  return entry >= 0 && entry <= 1 ? entry : null;
}

export function segmentContact(from: CombatPoint, to: CombatPoint, fraction: number): CombatPoint {
  return {
    x: from.x + (to.x - from.x) * fraction,
    y: from.y + (to.y - from.y) * fraction,
  };
}
