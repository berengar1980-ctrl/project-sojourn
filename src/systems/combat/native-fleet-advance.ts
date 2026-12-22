import { InertialPlanningBudget } from '../navigation/inertial-planning-budget';
import type { FleetEncounterPolicy } from './native-fleet-ship-types';
import type { NativeFleetBoarding } from './native-fleet-boarding';
import { advanceCombatAsteroids } from './combat-asteroid-motion';
import { getShipDefinition } from '../ships';
import { shipShieldFootprint } from '../../core/ship-contact-geometry';
import type { StrategicCombatBystander } from './strategic-combat-bystander-types';
import { materializeNativeFleetWrecks } from './native-fleet-wrecks';
import type {
  CombatVisualAsteroid,
  MutableCombatant,
  StrategicCombatArenaOptions,
  StrategicCombatObstacle,
} from './strategic-combat-types';
import { resolveCombatantCollision } from './combat-contact-response';
import {
  claimContactPair as claimPair,
  contactPairKey as pairKey,
  claimFieldContact,
  claimAsteroidImpactPair,
  claimFieldAsteroidImpact,
  claimFieldActorTick,
  claimFieldRamImpact,
  claimFieldGrapple,
  fieldCombatActors,
  fieldCombatActor,
  fieldCombatOwnsId,
  fieldCombatOwnedIds,
  hasFieldContactStep,
  recordForeignContact,
  registerFieldCombatActors,
} from './field-contact-authority';
import type { FleetCombatContacts, StrategicCombatService } from './strategic-combat-service-types';

export function escapedNativeFleetShips(services: readonly StrategicCombatService[]): Set<string> {
  const escaped = new Set<string>();
  for (const service of services) {
    const state = service.getStatus();
    if (state.outcomeReason !== 'escape') continue;
    if (state.winner === 'defender') escaped.add(state.attackerId);
    else if (state.winner === 'attacker') escaped.add(state.defenderId);
  }
  return escaped;
}

interface NativeFleetFrame {
  readonly actorById: ReadonlyMap<string, MutableCombatant>;
  readonly services: readonly StrategicCombatService[];
  readonly actors: readonly MutableCombatant[];
  readonly baseObstacles: StrategicCombatObstacle[];
  readonly allObstacles: readonly StrategicCombatObstacle[][];
  readonly asteroidWorld: CombatVisualAsteroid[];
  readonly arena: StrategicCombatArenaOptions;
  readonly recordedWrecks: Set<string>;
  /** Completed escapes must remain recorded after the native target is reassigned. */
  readonly escapedRecords: Set<string>;
  readonly radiusById: ReadonlyMap<string, number>;
  readonly seed: number;
  readonly elapsed: number;
  readonly hostile: (source: string, target: string) => boolean;
  readonly dt: number;
  readonly bystanders: readonly StrategicCombatBystander[];
  readonly ramContacts: Map<string, number>;
  readonly boarding: NativeFleetBoarding;
  readonly encounterPolicy?: FleetEncounterPolicy;
}

function dynamicWreckBlockers(frame: NativeFleetFrame): StrategicCombatObstacle[] {
  const fixed = new Set(frame.baseObstacles.map((obstacle) => obstacle.id));
  return frame.asteroidWorld
    .filter((rock) => rock.combatWreckVariant && !fixed.has(rock.id))
    .map(wreckObstacle);
}

function wreckObstacle(rock: CombatVisualAsteroid): StrategicCombatObstacle {
  return { id: rock.id, position: rock.position, radius: rock.collisionRadius ?? rock.radius };
}

/** Neutral traffic uses the same navigation footprint as the civilian field.
 * Fleet combatants keep their native tactical radius and contact ownership.
 */
export function neutralFleetBlocker(
  ship: StrategicCombatBystander,
  radiusById: ReadonlyMap<string, number>
): StrategicCombatObstacle {
  const configured = radiusById.get(ship.id);
  const definition = getShipDefinition(ship.shipId);
  const pose = ship.fieldContact?.pose ?? ship;
  const footprint =
    configured === undefined && definition
      ? shipShieldFootprint(definition, pose.position, pose.headingRadians)
      : { position: pose.position, radius: configured ?? 30 };
  return {
    id: 'ship:' + ship.id,
    ...footprint,
    ...(ship.onWeaponHit ? { onWeaponHit: ship.onWeaponHit } : {}),
    ...(ship.fieldContact ? { velocity: ship.fieldContact.pose.velocity } : {}),
  };
}

function fleetContacts(frame: NativeFleetFrame, escaped: ReadonlySet<string>): FleetCombatContacts {
  const activePairs = new Set<string>();
  const hullContacts = new Set<string>();
  const asteroidImpacts = new Set<string>();
  const grapples = new Set<string>();
  const actorTicks = new Set<string>();
  const actors = new Map(frame.actors.map((ship) => [ship.setup.id, ship]));
  for (const service of frame.services) {
    const status = service.getStatus();
    if (!status.winner) activePairs.add(pairKey(status.attackerId, status.defenderId));
  }
  const world = hasFieldContactStep(frame.arena.fieldWorld) ? frame.arena.fieldWorld : undefined;
  const claimHullContact = (first: string, second: string) =>
    world ? claimFieldContact(world, first, second) : claimPair(hullContacts, first, second);
  const planningBudget = new InertialPlanningBudget(3);
  planningBudget.beginTick();
  return {
    planningBudget,
    ...(frame.encounterPolicy
      ? {
          stationTarget: frame.encounterPolicy.stationTarget,
          externalTarget: (id: string) => id === frame.encounterPolicy?.externalTargetId,
        }
      : {}),
    elapsedSeconds: frame.elapsed,
    isBoarding: (id) => frame.boarding.includes(id),
    additionalBoardingHostiles(shipId, targetId) {
      let count = 0;
      for (const actor of frame.actors) {
        const id = actor.setup.id;
        if (id === shipId || id === targetId || actor.hullHp <= 0 || escaped.has(id)) continue;
        if (activePairs.has(pairKey(shipId, id))) count += 1;
      }
      return count;
    },
    claimActorTick(id) {
      if (world) return claimFieldActorTick(world, id);
      if (actorTicks.has(id)) return false;
      actorTicks.add(id);
      return true;
    },
    claimHullContact,
    claimAsteroidImpact: (shipId, asteroidId) =>
      world
        ? claimFieldAsteroidImpact(world, shipId, asteroidId)
        : claimAsteroidImpactPair(asteroidImpacts, shipId, asteroidId),
    claimGrapple: (first, second) =>
      world ? claimFieldGrapple(world, first, second) : claimPair(grapples, first, second),
    claimRamImpact(first, second) {
      const key = pairKey(first, second);
      if (frame.elapsed - (frame.ramContacts.get(key) ?? -Infinity) < 0.9) return false;
      if (world && !claimFieldRamImpact(world, first, second)) return false;
      frame.ramContacts.set(key, frame.elapsed);
      return true;
    },
    resolveFleetBystander(ship, bystanderId) {
      const local = actors.get(bystanderId);
      const other = local ?? (world ? fieldCombatActor(world, bystanderId) : undefined);
      if (!other) return Boolean(world && fieldCombatOwnsId(world, bystanderId));
      // Active opponents run their own ram and hull phases. Applying a
      // bystander correction first would swallow that pair's ram impact.
      const active = activePairs.has(pairKey(ship.setup.id, bystanderId));
      if (!active && other.hullHp > 0 && !escaped.has(bystanderId)) {
        const resolved = resolveCombatantCollision(ship, other, claimHullContact, undefined, true);
        if (resolved && !local && world) recordForeignContact(world);
      }
      return true;
    },
  };
}

export function removeCapturedObstacles(
  blockerLists: readonly StrategicCombatObstacle[][],
  initialRockIds: ReadonlySet<string>,
  remaining: readonly CombatVisualAsteroid[],
  removed?: Set<string>
): void {
  const remainingIds = new Set(remaining.map((rock) => rock.id));
  for (const id of initialRockIds) if (!remainingIds.has(id)) removed?.add(id);
  for (const blockers of blockerLists) {
    for (let index = blockers.length - 1; index >= 0; index--) {
      const id = blockers[index]!.id;
      if (initialRockIds.has(id) && !remainingIds.has(id)) blockers.splice(index, 1);
    }
  }
}

function refreshSharedBlockers(frame: NativeFleetFrame): void {
  const world = frame.arena.fieldWorld;
  if (!world) return;
  const bodies = new Map(world.asteroids.map((body) => [body.id, body]));
  for (let i = frame.baseObstacles.length - 1; i >= 0; i--) {
    const blocker = frame.baseObstacles[i]!;
    if (world.removedIds.has(blocker.id)) frame.baseObstacles.splice(i, 1);
    else {
      const current = bodies.get(blocker.id);
      if (current) Object.assign(blocker.position, current.position);
    }
  }
}

function stepWorld(frame: NativeFleetFrame): void {
  const { arena, dt, actors, asteroidWorld, recordedWrecks, seed, elapsed } = frame;
  if (!arena.fieldWorld?.advanced) {
    advanceCombatAsteroids(arena, dt);
    if (arena.fieldWorld) arena.fieldWorld.advanced = true;
  }
  refreshSharedBlockers(frame);
  materializeNativeFleetWrecks(actors, asteroidWorld, recordedWrecks, seed, elapsed);
}

interface FrameTraffic {
  readonly actorIds: ReadonlySet<string>;
  readonly world: StrategicCombatArenaOptions['fieldWorld'];
  readonly neutral: readonly StrategicCombatBystander[];
}

function frameTraffic(frame: NativeFleetFrame): FrameTraffic {
  const actorIds = new Set(frame.actors.map((actor) => actor.setup.id));
  const world = hasFieldContactStep(frame.arena.fieldWorld) ? frame.arena.fieldWorld : undefined;
  if (world) registerFieldCombatActors(world, frame.actors, (id) => frame.escapedRecords.has(id));
  const ownedIds = world ? fieldCombatOwnedIds(world) : actorIds;
  return {
    actorIds,
    world,
    neutral: frame.bystanders.filter((ship) => !ownedIds.has(ship.id)),
  };
}

function duelTraffic(
  frame: NativeFleetFrame,
  traffic: FrameTraffic,
  duelIds: ReadonlySet<string>,
  escaped: ReadonlySet<string>,
  wreckBlockers: readonly StrategicCombatObstacle[]
) {
  const foreign = traffic.world
    ? [...fieldCombatActors(traffic.world).values()].filter(
        (actor) => !traffic.actorIds.has(actor.setup.id)
      )
    : [];
  const others = [...frame.actors, ...foreign]
    .filter(
      (actor) => !duelIds.has(actor.setup.id) && actor.hullHp > 0 && !escaped.has(actor.setup.id)
    )
    .map((actor) => ({
      id: actor.setup.id,
      shipId: actor.setup.shipId,
      position: actor.position,
      headingRadians: actor.headingRadians,
      velocity: actor.velocity,
      ...(actor.setup.id === frame.encounterPolicy?.externalTargetId
        ? {
            onWeaponHit: (
              hit: Parameters<NonNullable<StrategicCombatObstacle['onWeaponHit']>>[0]
            ) => hit(actor),
          }
        : {}),
    }));
  const blockers = [
    ...frame.baseObstacles,
    ...wreckBlockers,
    ...traffic.neutral.map((ship) => neutralFleetBlocker(ship, frame.radiusById)),
    ...others.map((ship) => ({
      id: 'ship:' + ship.id,
      position: ship.position,
      radius: frame.radiusById.get(ship.id) ?? 35,
      velocity: ship.velocity,
      ...(ship.onWeaponHit ? { onWeaponHit: ship.onWeaponHit } : {}),
    })),
  ];
  return { blockers, bystanders: [...others, ...traffic.neutral] };
}

/** One asteroid tick, one native actor tick, one recorded wreck per vessel. */
function stepPending(frame: NativeFleetFrame, traffic: FrameTraffic, escaped: ReadonlySet<string>) {
  const { actors, services, dt, elapsed, asteroidWorld, recordedWrecks, seed } = frame;
  let wreckBlockers = dynamicWreckBlockers(frame);
  const beforeOrdnance = asteroidWorld.length;
  const ordnance = {
    actors: frame.actorById,
    escaped,
    dt,
    elapsed,
    hostile: frame.hostile,
    obstacles: (source: string, target: string) =>
      duelTraffic(frame, traffic, new Set([source, target]), escaped, wreckBlockers).blockers,
  };
  for (const service of services) service.advanceOrdnance?.(ordnance);
  materializeNativeFleetWrecks(actors, asteroidWorld, recordedWrecks, seed, elapsed);
  if (asteroidWorld.length !== beforeOrdnance) wreckBlockers = dynamicWreckBlockers(frame);
  return wreckBlockers;
}

export function advanceNativeFleetFrame(frame: NativeFleetFrame): void {
  const {
    services,
    actors,
    baseObstacles,
    allObstacles,
    asteroidWorld,
    arena,
    recordedWrecks,
    escapedRecords,
    seed,
    elapsed,
    dt,
  } = frame;
  stepWorld(frame);
  const traffic = frameTraffic(frame);
  const escaped = new Set([...escapedRecords, ...escapedNativeFleetShips(services)]);
  for (const id of escaped) escapedRecords.add(id);
  frame.boarding.resolve(elapsed, true);
  materializeNativeFleetWrecks(actors, asteroidWorld, recordedWrecks, seed, elapsed);
  let wreckBlockers = stepPending(frame, traffic, escaped);
  const contacts = fleetContacts(frame, escaped);
  const initialRockIds = new Set(asteroidWorld.map((rock) => rock.id));
  for (const [index, service] of services.entries()) {
    const source = service.getParallelActor?.('attacker');
    const target = service.getParallelActor?.('defender');
    if (!source || !target) throw new Error('Missing native fleet combat actor');
    // A shared target may have escaped through another active duel.
    // Do not move either participant until that service is reassigned.
    if (service.getStatus().winner || escaped.has(source.setup.id) || escaped.has(target.setup.id))
      continue;
    const duelIds = new Set([source.setup.id, target.setup.id]);
    const view = duelTraffic(frame, traffic, duelIds, escaped, wreckBlockers);
    const blockers = allObstacles[index]!;
    blockers.length = 0;
    blockers.push(...view.blockers);
    service.setBystanders(view.bystanders);
    const rockCount = asteroidWorld.length;
    service.advance(dt, contacts);
    const state = service.getStatus();
    if (state.outcomeReason === 'escape') {
      const escapedId =
        state.winner === 'defender'
          ? state.attackerId
          : state.winner === 'attacker'
            ? state.defenderId
            : null;
      if (escapedId) {
        escaped.add(escapedId);
        escapedRecords.add(escapedId);
      }
    }
    const npcBoarding = frame.boarding.start(service, state, elapsed);
    frame.boarding.resolve(elapsed, false);
    const removedRock = asteroidWorld.length !== rockCount;
    if (removedRock)
      removeCapturedObstacles(
        [baseObstacles, ...allObstacles],
        initialRockIds,
        asteroidWorld,
        arena.fieldWorld?.removedIds
      );
    materializeNativeFleetWrecks(actors, asteroidWorld, recordedWrecks, seed, elapsed);
    if (removedRock || asteroidWorld.length !== rockCount) {
      wreckBlockers = dynamicWreckBlockers(frame);
    }
    if (state.boardingInitiator && !npcBoarding) break;
  }
}
