import { fleetArrivalPosition } from './combat-field-spawns';
import { createStrategicCombatService } from './strategic-combat-service';
import type { NativeDuelShip } from './native-fleet-ship-types';
import type { NativeFleetDriver } from './native-fleet-reassignment';
import type {
  MutableCombatant,
  StrategicCombatArenaOptions,
  StrategicCombatObstacle,
} from './strategic-combat-types';
import type { StrategicCombatService } from './strategic-combat-service-types';
import type { StrategicCombatBystander } from './strategic-combat-bystander-types';
import type { FleetHostility } from './native-fleet-hostility';

export interface NativeFleetJoinContext {
  readonly services: StrategicCombatService[];
  readonly supporters: StrategicCombatService[];
  readonly actors: MutableCombatant[];
  readonly drivers: NativeFleetDriver[];
  readonly teams: Map<string, string>;
  readonly escaped: ReadonlySet<string>;
  readonly radii: Map<string, number>;
  readonly bystanders: readonly StrategicCombatBystander[];
  readonly arena: StrategicCombatArenaOptions;
  readonly obstacleSet: () => StrategicCombatObstacle[];
  readonly seed: number;
  readonly hostility: FleetHostility;
}

function fleetRadius(vessel: MutableCombatant): number {
  const shield = vessel.setup.shieldGeometry;
  return Math.max(18, Math.max(shield?.radiusX ?? 35, shield?.radiusY ?? 24) * 0.85);
}

function actor(service: StrategicCombatService, side: 'attacker' | 'defender'): MutableCombatant {
  const value = service.getParallelActor?.(side);
  if (!value) throw new Error('Native parallel duel requires a live combatant reference');
  return value;
}

export function joinNativeFleetShip(
  context: NativeFleetJoinContext,
  ship: NativeDuelShip,
  conflictKey?: string,
  targetId?: string
): boolean {
  const { actors, teams, hostility, escaped, arena, seed, obstacleSet } = context;
  const id = ship.setup.id;
  if (actors.some((entry) => entry.setup.id === id)) return false;
  const affiliation = conflictKey ?? ship.team;
  const target = actors
    .filter(
      (entry) =>
        (!targetId || entry.setup.id === targetId) &&
        entry.hullHp > 0 &&
        !escaped.has(entry.setup.id) &&
        (hostility(affiliation, teams.get(entry.setup.id)!) ||
          hostility(teams.get(entry.setup.id)!, affiliation))
    )
    .sort((a, b) => {
      const position = ship.position;
      const distance = position
        ? Math.hypot(a.position.x - position.x, a.position.y - position.y) -
          Math.hypot(b.position.x - position.x, b.position.y - position.y)
        : 0;
      return distance || a.setup.id.localeCompare(b.setup.id);
    })[0];
  if (!target) return false;
  const position = fleetArrivalPosition(context, ship.position);
  if (!position) return false;
  const service = createStrategicCombatService(
    ship.setup,
    target.setup,
    seed + actors.length,
    {
      ...arena,
      obstacles: obstacleSet(),
      attackerPosition: position,
      defenderPosition: target.position,
      attackerHeadingRadians: ship.headingRadians ?? (ship.team === 'a' ? 0 : Math.PI),
      defenderHeadingRadians: target.headingRadians,
      ...(ship.velocity ? { attackerVelocity: ship.velocity } : {}),
      defenderVelocity: target.velocity,
    },
    undefined,
    true,
    target
  );
  const entrant = actor(service, 'attacker');
  context.supporters.push(service);
  context.services.push(service);
  actors.push(entrant);
  context.drivers.push('attacker');
  teams.set(id, affiliation);
  context.radii.set(id, fleetRadius(entrant));
  return true;
}
