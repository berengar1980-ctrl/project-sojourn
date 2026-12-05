import { contactToLocal } from '../../core/combat-contact-anchor';
import type { CombatPoint, MutableCombatant } from './strategic-combat-types';

export interface HullScar {
  readonly id: number;
  readonly local: CombatPoint;
  readonly damage: number;
  readonly severity: number;
}

const MAX_SCARS = 48;

/** Visual state belongs to the physical actor, not a particular duel or renderer. */
export function addHullScar(
  ship: MutableCombatant,
  point: CombatPoint,
  damage: number
): void {
  if (!(damage > 0) || !Number.isFinite(point.x) || !Number.isFinite(point.y)) return;
  const local = contactToLocal(point, ship);
  const severity = Math.min(1, damage / Math.max(12, ship.hullMaxHp * 0.12));
  const scars = ship.hullScars ?? (ship.hullScars = []);
  const id = (ship.hullScarSerial ?? 0) + 1;
  ship.hullScarSerial = id;
  scars.push({ id, local, damage, severity });
  // Bound memory; combine nearby marks before evicting an old one.
  if (scars.length <= MAX_SCARS) return;
  const oldest = scars.shift()!;
  const nearest = scars.reduce((best, candidate) =>
    Math.hypot(candidate.local.x - oldest.local.x, candidate.local.y - oldest.local.y) <
    Math.hypot(best.local.x - oldest.local.x, best.local.y - oldest.local.y)
      ? candidate
      : best
  );
  const index = scars.indexOf(nearest);
  scars[index] = {
    ...nearest,
    damage: nearest.damage + oldest.damage,
    severity: Math.min(1, nearest.severity + oldest.severity * 0.35),
  };
}
