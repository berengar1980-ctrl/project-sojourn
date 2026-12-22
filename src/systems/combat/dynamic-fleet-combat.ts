import { MAX_INERTIAL_FLEET_SHIPS } from '../navigation/inertial-planning-budget';
import {
  createParallelNativeDuels,
  type NativeDuelShip,
  type ParallelNativeDuels,
  type ParallelNativeDuelSnapshot,
} from './parallel-native-duels';
import { defaultFleetHostility, type FleetHostility } from './native-fleet-hostility';
import type {
  StrategicCombatArenaOptions,
  StrategicCombatSnapshot,
} from './strategic-combat-types';

/**
 * Unified combat entrance for campaign and manual PvP encounters.
 * Both call exactly the same native 1v1 services and fleet-frame coordinator.
 * Teams/organizations may be arbitrary; hostility is per ship when desired.
 */
export function createDynamicFleetCombat(
  ships: readonly NativeDuelShip[],
  arena: StrategicCombatArenaOptions,
  seed = 1,
  hostility: FleetHostility = defaultFleetHostility,
  conflictKeys: ReadonlyMap<string, string> = new Map()
): ParallelNativeDuels {
  if (ships.length > MAX_INERTIAL_FLEET_SHIPS)
    throw new Error('A fleet encounter supports at most twenty ships');
  if (ships.length < 2) throw new Error('A native fleet encounter requires two ships');
  if (new Set(ships.map((ship) => ship.setup.id)).size !== ships.length)
    throw new Error('Native fleet encounter ship IDs must be unique');
  const key = (ship: NativeDuelShip): string => conflictKeys.get(ship.setup.id) ?? ship.team;
  const opposed = (a: NativeDuelShip, b: NativeDuelShip) =>
    hostility(key(a), key(b)) || hostility(key(b), key(a));
  const a = ships.filter((ship) => ship.team === 'a');
  const b = ships.filter((ship) => ship.team === 'b');
  // Only use the native two-team schedule when every possible pairing is legal.
  if (
    a.length + b.length === ships.length &&
    a.length &&
    b.length &&
    a.length <= 6 &&
    b.length <= 6 &&
    a.every((left) => b.every((right) => opposed(left, right)))
  ) {
    return createParallelNativeDuels(ships, arena, seed, hostility, conflictKeys);
  }
  const { pairs, arrivals } = planFleetEntries(ships, opposed);
  const native = createParallelNativeDuels(
    pairs,
    arena,
    seed,
    hostility,
    new Map(ships.map((ship) => [ship.setup.id, key(ship)]))
  );
  for (const ship of arrivals) {
    if (!native.addShip(ship, key(ship)))
      throw new Error('Unable to place fleet ship: ' + ship.setup.id);
  }
  return native;
}

// Seed one native duel per independent conflict. Order later arrivals so that
// at least one of their enemies is already present before each join.
function planFleetEntries(
  ships: readonly NativeDuelShip[],
  opposed: (a: NativeDuelShip, b: NativeDuelShip) => boolean
) {
  const pending = new Set(ships);
  const pairs: NativeDuelShip[] = [];
  const arrivals: NativeDuelShip[] = [];
  for (const first of pending) {
    pending.delete(first);
    const second = [...pending].find((other) => opposed(first, other));
    if (!second) throw new Error('Fleet ship has no hostile target: ' + first.setup.id);
    pending.delete(second);
    pairs.push({ ...first, team: 'a' }, { ...second, team: 'b' });
    const connected = [first, second];
    for (const actor of connected) {
      for (const next of pending) {
        if (!opposed(actor, next)) continue;
        pending.delete(next);
        connected.push(next);
        arrivals.push(next);
      }
    }
  }
  return { pairs, arrivals };
}

/** Every native driver whose actors are mirrored into a local field. */
export function localFieldDuels(
  background: readonly StrategicCombatSnapshot[],
  fleet: ParallelNativeDuelSnapshot | null | undefined
): readonly StrategicCombatSnapshot[] {
  return fleet ? [...background, ...fleet.duels, ...fleet.supporters] : background;
}
