import { appendHullScar } from '../../core/hull-scars';
import type { CombatPoint, MutableCombatant } from './strategic-combat-types';
export type { HullScar } from '../../core/hull-scars';

export function addHullScar(
  ship: MutableCombatant,
  point: CombatPoint,
  damage: number,
  weaponSource?: CombatPoint
): void {
  if (!(damage > 0)) return;
  const maximum = Number.isFinite(ship.hullMaxHp) ? ship.hullMaxHp : 100;
  const previous = ship.hullHp + damage >= maximum ? [] : (ship.hullScars ?? []);
  const id = Math.max(ship.hullScarSerial ?? 0, ...previous.map((scar) => scar.id)) + 1;
  ship.hullScarSerial = id;
  ship.hullScars = appendHullScar(previous, ship, point, damage, maximum, id, weaponSource);
}
