import { MAX_INERTIAL_FLEET_SHIPS } from '../navigation/inertial-planning-budget';
import type { NativeDuelShip } from './native-fleet-ship-types';
import type { MutableCombatant } from './strategic-combat-types';

export type FleetHostility = (sourceFaction: string, targetFaction: string) => boolean;

export const defaultFleetHostility: FleetHostility = (source, target) => source !== target;

export function isFleetHostile(
  source: MutableCombatant,
  target: MutableCombatant,
  factions: ReadonlyMap<string, string>,
  hostility: FleetHostility
): boolean {
  const sourceFaction = factions.get(source.setup.id);
  const targetFaction = factions.get(target.setup.id);
  return (
    sourceFaction !== undefined &&
    targetFaction !== undefined &&
    hostility(sourceFaction, targetFaction)
  );
}

/** Finish only when no hostile pair is still alive, regardless of faction count. */
export function hasActiveFleetHostilities(
  ships: readonly MutableCombatant[],
  escaped: ReadonlySet<string>,
  factions: ReadonlyMap<string, string>,
  hostility: FleetHostility
): boolean {
  const live = ships.filter((ship) => ship.hullHp > 0 && !escaped.has(ship.setup.id));
  return live.some((source) =>
    live.some(
      (target) =>
        source !== target &&
        (isFleetHostile(source, target, factions, hostility) ||
          isFleetHostile(target, source, factions, hostility))
    )
  );
}

export function validFleetSize(
  first: readonly NativeDuelShip[],
  second: readonly NativeDuelShip[],
  keys: ReadonlyMap<string, string> | undefined,
  hostile: FleetHostility
) {
  if (!first.length || !second.length) return false;
  if (first.length <= 6 && second.length <= 6) return true;
  // A multi-faction encounter can seed more than six independent pairs.
  // Verify that every enemy is in the same pair, never on a different row.
  if (!keys || first.length !== second.length || first.length * 2 > MAX_INERTIAL_FLEET_SHIPS)
    return false;
  const key = (s: NativeDuelShip) => keys.get(s.setup.id) ?? s.team;
  const opposed = (a: NativeDuelShip, b: NativeDuelShip) =>
    hostile(key(a), key(b)) || hostile(key(b), key(a));
  return first.every((left, i) => {
    const right = second[i]!;
    return (
      opposed(left, right) &&
      first.every(
        (other, j) =>
          i === j ||
          (!opposed(left, other) &&
            !opposed(right, other) &&
            !opposed(left, second[j]!) &&
            !opposed(right, second[j]!))
      )
    );
  });
}
