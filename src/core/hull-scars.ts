import type { WorldPoint } from './world-types';
import { contactToLocal, type CombatContactPose } from './combat-contact-anchor';

export interface HullScar {
  readonly id: number;
  readonly local: WorldPoint;
  /** Incoming weapon position in the ship's own axes at impact. */
  readonly weaponSource?: WorldPoint;
  readonly damage: number;
  readonly severity: number;
}

export interface HullCondition {
  readonly shieldHp: number;
  readonly hullHp: number;
  readonly hullScars?: readonly HullScar[];
}

export function copyHullScars(scars: readonly HullScar[] = []): HullScar[] {
  return scars.map((scar) => ({
    ...scar,
    local: { ...scar.local },
    ...(scar.weaponSource ? { weaponSource: { ...scar.weaponSource } } : {}),
  }));
}

export function validHullScars(value: unknown): value is HullScar[] {
  if (!Array.isArray(value) || value.length > 48) return false;
  return value.every(
    (scar) =>
      scar &&
      Number.isSafeInteger(scar.id) &&
      scar.id > 0 &&
      scar.local &&
      Number.isFinite(scar.local.x) &&
      Number.isFinite(scar.local.y) &&
      Number.isFinite(scar.damage) &&
      scar.damage > 0 &&
      Number.isFinite(scar.severity) &&
      scar.severity >= 0 &&
      scar.severity <= 1 &&
      validWeaponSource(scar.weaponSource)
  );
}

export function appendHullScar(
  scars: readonly HullScar[],
  pose: CombatContactPose,
  point: WorldPoint,
  damage: number,
  maximum: number,
  id = Math.max(0, ...scars.map((scar) => scar.id)) + 1,
  weaponSource?: WorldPoint
): HullScar[] {
  if (!(damage > 0) || !Number.isFinite(damage)) return copyHullScars(scars);
  const local = contactToLocal(point, pose);
  if (!Number.isFinite(local.x) || !Number.isFinite(local.y)) return copyHullScars(scars);
  const severity = Math.min(1, damage / Math.max(12, maximum * 0.12));
  const source = weaponSource ? contactToLocal(weaponSource, pose) : undefined;
  const entry = source && validWeaponSource(source) ? { weaponSource: source } : {};
  const result = [...scars, { id, local, damage, severity, ...entry }];
  if (result.length <= 48) return result;
  const oldest = result.shift()!;
  const nearest = result.reduce((best, candidate) =>
    Math.hypot(candidate.local.x - oldest.local.x, candidate.local.y - oldest.local.y) <
    Math.hypot(best.local.x - oldest.local.x, best.local.y - oldest.local.y)
      ? candidate
      : best
  );
  result[result.indexOf(nearest)] = {
    ...nearest,
    damage: nearest.damage + oldest.damage,
    severity: Math.min(1, nearest.severity + oldest.severity * 0.35),
  };
  return result;
}

export function repairHullScars(scars: readonly HullScar[], points: number): HullScar[] {
  let remaining = Math.max(0, points);
  const result: HullScar[] = [];
  for (const scar of scars) {
    const repaired = Math.min(remaining, scar.damage);
    remaining -= repaired;
    if (repaired < scar.damage) {
      const damage = scar.damage - repaired;
      result.push({ ...scar, damage, severity: scar.severity * (damage / scar.damage) });
    }
  }
  return result;
}

function validWeaponSource(source: unknown): boolean {
  if (source === undefined) return true;
  if (source === null || typeof source !== 'object') return false;
  const point = source as Partial<WorldPoint>;
  return Number.isFinite(point.x) && Number.isFinite(point.y);
}
