import { MAX_INERTIAL_FLEET_SHIPS } from '../navigation/inertial-planning-budget';
import { boundedSimulationStep, COMBAT_STEP_SECONDS } from '../../core/simulation-step';
import { fieldStart } from './combat-field-spawns';
import type { StrategicCombatBystander } from './strategic-combat-bystander-types';
import {
  defaultFleetHostility,
  hasActiveFleetHostilities,
  type FleetHostility,
} from './native-fleet-hostility';
import { createStrategicCombatService } from './strategic-combat-service';
import { createNativeFleetPlayerTargeting } from './native-fleet-player-targeting';
import { joinNativeFleetShip } from './native-fleet-join';
import { buildCombatArena } from './strategic-combat-arena';
import { NativeFleetBoarding } from './native-fleet-boarding';
import {
  removeCapturedObstacles,
  advanceNativeFleetFrame,
  escapedNativeFleetShips,
} from './native-fleet-advance';
import { fieldContactRevision } from './field-contact-authority';
import {
  configureExternalTarget,
  encounterPriorityTarget,
  reassignNativeFleetTargets,
  repairNativeFleetSupportChains,
  type NativeFleetDriver,
} from './native-fleet-reassignment';
import {
  activeNativeFleetEngagements,
  type NativeFleetEngagement,
} from './native-fleet-engagements';
export type { NativeFleetEngagement } from './native-fleet-engagements';
import type {
  CombatPoint,
  MutableCombatant,
  StrategicCombatArenaOptions,
  StrategicCombatSnapshot,
  StrategicCombatObstacle,
  CombatVisualAsteroid,
} from './strategic-combat-types';
import type { StrategicCombatService } from './strategic-combat-service-types';
import type { NativeDuelShip, FleetEncounterPolicy } from './native-fleet-ship-types';
export type { NativeDuelShip } from './native-fleet-ship-types';
export interface ParallelNativeDuelSnapshot {
  readonly duels: readonly StrategicCombatSnapshot[];
  /** One-sided original 1vs1 AI participants; defender is a shared live ship. */
  readonly supporters: readonly StrategicCombatSnapshot[];
  readonly elapsedSeconds: number;
  readonly finished: boolean;
  readonly escapedShipIds: readonly string[];
  /** A duel draws one solid link; support is dashed; temporary player links are red. */
  readonly engagements: readonly NativeFleetEngagement[];
}
export interface ParallelNativeDuels {
  readonly duels: readonly StrategicCombatService[];
  readonly supporters: readonly StrategicCombatService[];
  getActor(id: string): MutableCombatant | null;
  fieldActors(): readonly MutableCombatant[];
  removeFieldBody(id: string): void;
  /** World traffic is a physical bystander, not an automatically hostile combatant. */
  setBystanders(ships: readonly StrategicCombatBystander[]): void;
  /** Bring an existing campaign or test ship into the live battle exactly once. */
  addShip(ship: NativeDuelShip, conflictKey?: string, targetId?: string): boolean;
  /** Enroll a ship directly against the player when the player explicitly attacks it. */
  addPlayerAttackedShip(ship: NativeDuelShip, playerId: string): boolean;
  hostileTargets(id: string): readonly string[];
  getCombatOwner(id: string): {
    readonly service: StrategicCombatService;
    readonly side: 'attacker' | 'defender';
  } | null;
  /** Change a live player-owned fleet actor's target without cloning its combat state. */
  selectPlayerTarget(playerId: string, targetId: string): boolean;
  tick(dt: number, beforePrimaryAttackerReplacement?: () => void): ParallelNativeDuelSnapshot;
  advance(dt: number, beforePrimaryAttackerReplacement?: () => void): void;
  isFinished(): boolean;
  drainNpcBoardingResults(): readonly StrategicCombatSnapshot[];
  boardingService(shipId?: string): StrategicCombatService | undefined;
  hasEscaped(shipId: string): boolean;
  getSnapshot(): ParallelNativeDuelSnapshot;
}

function nativeActor(
  service: StrategicCombatService,
  side: 'attacker' | 'defender'
): MutableCombatant {
  const actor = service.getParallelActor?.(side);
  if (!actor) throw new Error('Native parallel duel requires a live combatant reference');
  return actor;
}

function nativeTeamActors(
  pairs: readonly StrategicCombatService[],
  extra: readonly StrategicCombatService[]
): MutableCombatant[] {
  // Only the PAIR owner drives paired ships; an extra service owns only its
  // attacker. Its defender reference points to an existing paired actor.
  return [
    ...pairs.flatMap((service) => [
      nativeActor(service, 'attacker'),
      nativeActor(service, 'defender'),
    ]),
    ...extra.map((service) => nativeActor(service, 'attacker')),
  ];
}

function pairFields(
  arena: StrategicCombatArenaOptions,
  obstacles: StrategicCombatObstacle[],
  ship: NativeDuelShip,
  target: NativeDuelShip,
  from: CombatPoint,
  to: CombatPoint
): StrategicCombatArenaOptions {
  return {
    ...arena,
    obstacles,
    attackerPosition: from,
    defenderPosition: to,
    attackerHeadingRadians:
      ship.headingRadians ?? arena.attackerHeadingRadians ?? (ship.team === 'a' ? 0 : Math.PI),
    defenderHeadingRadians:
      target.headingRadians ?? arena.defenderHeadingRadians ?? (target.team === 'a' ? 0 : Math.PI),
    ...(ship.velocity ? { attackerVelocity: ship.velocity } : {}),
    ...(target.velocity ? { defenderVelocity: target.velocity } : {}),
  };
}

/**
 * Each paired ship has exactly one original 1vs1 service. Surplus ships use
 * the same original tactical/weapon code but tick only their OWN combatant.
 * Their target is a reference to the real paired ship, never a copied actor.
 */
function createNativeDuelServices(
  first: readonly NativeDuelShip[],
  second: readonly NativeDuelShip[],
  arena: StrategicCombatArenaOptions,
  seed: number,
  obstacleSet: () => StrategicCombatObstacle[]
): { pairs: StrategicCombatService[]; supporters: StrategicCombatService[] } {
  const paired = Math.min(first.length, second.length);
  const pairs = Array.from({ length: paired }, (_, index) => {
    const ship = first[index]!;
    const target = second[index]!;
    return createStrategicCombatService(
      ship.setup,
      target.setup,
      seed + index,
      pairFields(
        arena,
        obstacleSet(),
        ship,
        target,
        ship.position ??
          (index === 0 ? arena.attackerPosition : undefined) ??
          fieldStart(arena, 'a', index, first.length),
        target.position ??
          (index === 0 ? arena.defenderPosition : undefined) ??
          fieldStart(arena, 'b', index, second.length)
      ),
      undefined,
      true
    );
  });
  const extraShips = [
    ...first.slice(paired).map((ship, index) => ({
      ship,
      index: paired + index,
      size: first.length,
      targetSide: 'defender' as const,
    })),
    ...second.slice(paired).map((ship, index) => ({
      ship,
      index: paired + index,
      size: second.length,
      targetSide: 'attacker' as const,
    })),
  ];
  const supporters = extraShips.map((entry, index) => {
    const targetActor = nativeActor(pairs[index % pairs.length]!, entry.targetSide);
    return createStrategicCombatService(
      entry.ship.setup,
      targetActor.setup,
      seed + paired + index,
      pairFields(
        arena,
        obstacleSet(),
        entry.ship,
        {
          id: targetActor.setup.id,
          team: entry.ship.team === 'a' ? 'b' : 'a',
          setup: targetActor.setup,
        },
        entry.ship.position ?? fieldStart(arena, entry.ship.team, entry.index, entry.size),
        targetActor.position
      ),
      undefined,
      true,
      targetActor
    );
  });
  return { pairs, supporters };
}

function nativeFootprintRadius(actor: MutableCombatant): number {
  const shield = actor.setup.shieldGeometry;
  return Math.max(18, Math.max(shield?.radiusX ?? 35, shield?.radiusY ?? 24) * 0.85);
}

function nativeFleetRadii(ships: readonly MutableCombatant[]): Map<string, number> {
  return new Map(ships.map((ship) => [ship.setup.id, nativeFootprintRadius(ship)] as const));
}

function nativeFleetFinished(
  actors: readonly MutableCombatant[],
  escaped: ReadonlySet<string>,
  factions: ReadonlyMap<string, string>,
  hostility: FleetHostility,
  services: readonly StrategicCombatService[]
): boolean {
  // A surrendered duel is over even if both hulls remain intact and hostile.
  // Never resurrect an already resolved battle merely because the participants survived.
  if (services.every((service) => service.getStatus().winner !== null)) return true;
  return !hasActiveFleetHostilities(actors, escaped, factions, hostility);
}

function validFleetSize(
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

// The shared frame coordinator keeps its mutable world and AI-owner maps together.
// eslint-disable-next-line max-lines-per-function
export function createParallelNativeDuels(
  ships: readonly NativeDuelShip[],
  arena: StrategicCombatArenaOptions,
  seed = 1,
  hostility: FleetHostility = defaultFleetHostility,
  conflictKeys?: ReadonlyMap<string, string>,
  restoredDuel?: StrategicCombatService,
  encounterPolicy?: FleetEncounterPolicy
): ParallelNativeDuels {
  const first = ships.filter((ship) => ship.team === 'a');
  const second = ships.filter((ship) => ship.team === 'b');
  if (!validFleetSize(first, second, conflictKeys, hostility)) {
    throw new Error('Parallel native duels require 1 to 6 ships per faction');
  }
  if (new Set(ships.map((ship) => ship.id)).size !== ships.length) {
    throw new Error('Native duel ship IDs must be unique');
  }
  // One physical world and exactly ONE visible escape gate for every native duel.
  // Shallow-copy the asteroid list so newly created wrecks do not mutate a
  // caller's prepared campaign/PvP map; the native bodies themselves stay shared.
  const baseObstacles = [...(arena.obstacles ?? [])];
  const fleetArena: StrategicCombatArenaOptions = {
    ...arena,
    ...(arena.backdropSeed !== undefined ? { useFieldBounds: true } : {}),
    obstacles: baseObstacles,
    asteroids: arena.fieldWorld?.asteroids ?? [...(arena.asteroids ?? [])],
    exitPoint:
      arena.exitPoint ??
      buildCombatArena(first[0]!.setup, second[0]!.setup, seed, arena).exitPoint!,
  };
  const asteroidWorld = fleetArena.asteroids as CombatVisualAsteroid[];
  const allObstacles: StrategicCombatObstacle[][] = [];
  const obstacleSet = (): StrategicCombatObstacle[] => {
    const blockers = [...baseObstacles];
    allObstacles.push(blockers);
    return blockers;
  };
  if (restoredDuel) restoredDuel.attachToFleet(obstacleSet(), asteroidWorld);
  const { pairs, supporters } = restoredDuel
    ? { pairs: [restoredDuel], supporters: [] as StrategicCombatService[] }
    : createNativeDuelServices(first, second, fleetArena, seed, obstacleSet);
  const services = [...pairs, ...supporters];
  const actors = nativeTeamActors(pairs, supporters);
  const recordedWrecks = new Set(
    actors
      .filter(
        (actor) =>
          actor.hullHp <= 0 &&
          asteroidWorld.some((rock) => rock.id === 'fleet-wreck:' + actor.setup.id)
      )
      .map((actor) => actor.setup.id)
  );
  const escapedRecords = new Set<string>();
  const ramContacts = new Map<string, number>();
  const actorById = new Map(actors.map((actor) => [actor.setup.id, actor]));
  // An encounter-aware policy may use individual ship IDs rather than broad
  // A/B test teams, allowing distinct player/NPC/drone/pirate relations.
  const teams = new Map<string, string>(
    ships.map((ship) => [ship.setup.id, conflictKeys?.get(ship.setup.id) ?? ship.team] as const)
  );
  const drivers: NativeFleetDriver[] = [
    ...pairs.map(() => 'both' as const),
    ...supporters.map(() => 'attacker' as const),
  ];
  configureExternalTarget(pairs, drivers, encounterPolicy);
  const priorityTarget = encounterPriorityTarget(encounterPolicy, actorById);
  let elapsed = restoredDuel?.getSnapshot().elapsedSeconds ?? 0;
  let bystanders: readonly StrategicCombatBystander[] = [];
  let cachedSnapshot: ParallelNativeDuelSnapshot | null = null;
  let cachedContactRevision = 0;
  const radiusById = nativeFleetRadii(actors);
  const boarding = new NativeFleetBoarding();
  const isFinished = () =>
    !boarding.active && nativeFleetFinished(actors, escapedRecords, teams, hostility, services);
  const boardingService = (shipId?: string) =>
    services.find((service) => {
      const state = service.getStatus();
      return (
        state.boardingInitiator !== null &&
        (shipId === undefined || state.attackerId === shipId || state.defenderId === shipId)
      );
    });
  const getSnapshot = (): ParallelNativeDuelSnapshot => {
    const revision = fieldContactRevision(fleetArena.fieldWorld);
    if (cachedSnapshot && revision === cachedContactRevision) return cachedSnapshot;
    cachedContactRevision = revision;
    const escaped = new Set([...escapedRecords, ...escapedNativeFleetShips(services)]);
    const visibleState = (service: StrategicCombatService) => {
      const state = service.getSnapshot();
      if (
        state.winner === null &&
        !escaped.has(state.attacker.id) &&
        !escaped.has(state.defender.id)
      )
        return state;
      return { ...state, projectiles: [], beams: [], thrownAsteroids: [] };
    };
    const duels = pairs.map(visibleState);
    const additional = supporters.map(visibleState);
    const states = [...duels, ...additional];
    const engagements = activeNativeFleetEngagements(states, drivers, pairs.length, escaped).map(
      (link) =>
        playerTargeting.isRedLink(link.sourceId, link.targetId)
          ? { ...link, role: 'linked' as const }
          : link
    );
    cachedSnapshot = {
      duels,
      supporters: additional,
      elapsedSeconds: elapsed,
      escapedShipIds: [...escaped],
      engagements,
      finished:
        !boarding.active && nativeFleetFinished(actors, escaped, teams, hostility, services),
    };
    return cachedSnapshot;
  };
  const playerTargeting = createNativeFleetPlayerTargeting({
    services,
    supporters,
    actors,
    actorById,
    drivers,
    teams,
    escaped: escapedRecords,
    hostility,
    arena: fleetArena,
    obstacleSet,
    seed,
    isFinished,
    getEngagements: () => getSnapshot().engagements,
  });

  const repairSupportChains = (): void =>
    repairNativeFleetSupportChains(
      { services, drivers, ships: actors, teams, hostility, escaped: escapedRecords },
      (source, target) =>
        target === encounterPolicy?.externalTargetId || playerTargeting.isRedLink(source, target)
    );

  const advance = (seconds: number, beforePrimaryAttackerReplacement?: () => void): void => {
    if (!Number.isFinite(seconds) || seconds <= 0) return;
    const dt = boundedSimulationStep(seconds, COMBAT_STEP_SECONDS);
    const previousEngagements = getSnapshot().engagements;
    cachedSnapshot = null;
    if (boarding.active || services.some((service) => !service.getStatus().winner)) elapsed += dt;
    advanceNativeFleetFrame({
      services,
      actors,
      baseObstacles,
      allObstacles,
      asteroidWorld,
      arena: fleetArena,
      recordedWrecks,
      escapedRecords,
      radiusById,
      seed,
      elapsed,
      dt,
      bystanders,
      ramContacts,
      boarding,
      ...(encounterPolicy ? { encounterPolicy } : {}),
    });
    playerTargeting.resolveFreedShips(previousEngagements);
    playerTargeting.restoreTargetsAfterLoss();
    reassignNativeFleetTargets({
      ...(beforePrimaryAttackerReplacement ? { beforePrimaryAttackerReplacement } : {}),
      services,
      drivers,
      ships: actors,
      teams,
      hostility,
      escaped: escapedRecords,
      ...(priorityTarget ? { priorityTarget } : {}),
    });
    repairSupportChains();
    playerTargeting.settleLinks();
    cachedSnapshot = null;
  };

  const joinShip = (
    ship: NativeDuelShip,
    conflictKey: string | undefined,
    targetId: string | undefined,
    prepareJoining: boolean
  ): boolean => {
    if (
      actors.filter((actor) => actor.hullHp > 0 && !escapedRecords.has(actor.setup.id)).length >=
      MAX_INERTIAL_FLEET_SHIPS
    ) {
      return false;
    }
    const joining = prepareJoining
      ? playerTargeting.prepareJoiningShip(ship, conflictKey, targetId)
      : { targetId, link: null };
    const joined = joinNativeFleetShip(
      {
        services,
        supporters,
        actors,
        drivers,
        teams,
        escaped: escapedRecords,
        radii: radiusById,
        bystanders,
        arena: fleetArena,
        obstacleSet,
        seed,
        hostility,
      },
      ship,
      conflictKey,
      joining.targetId
    );
    if (joined) {
      bystanders = bystanders.filter((entry) => entry.id !== ship.setup.id);
      const entrant = actors.at(-1)!;
      actorById.set(ship.id, entrant);
      playerTargeting.joinedShip(joining.link, entrant);
      repairSupportChains();
      cachedSnapshot = null;
    }
    return joined;
  };

  return {
    duels: pairs,
    supporters,
    addShip(ship, conflictKey, targetId) {
      return joinShip(ship, conflictKey, targetId, true);
    },
    addPlayerAttackedShip(ship, playerId) {
      return joinShip(ship, ship.setup.id, playerId, false);
    },
    selectPlayerTarget(playerId, targetId) {
      const selected = playerTargeting.selectPlayerTarget(playerId, targetId);
      if (selected) cachedSnapshot = null;
      return selected;
    },
    hostileTargets: playerTargeting.hostileTargets,
    getCombatOwner: playerTargeting.getCombatOwner,
    getActor: (id) => actorById.get(id) ?? null,
    fieldActors: () => actors,
    removeFieldBody(id) {
      const index = asteroidWorld.findIndex((body) => body.id === id);
      if (index < 0) return;
      asteroidWorld.splice(index, 1);
      removeCapturedObstacles(
        [baseObstacles, ...allObstacles],
        new Set([id]),
        asteroidWorld,
        fleetArena.fieldWorld?.removedIds
      );
      cachedSnapshot = null;
    },
    setBystanders(contacts) {
      bystanders = contacts.filter((ship) => !actorById.has(ship.id));
    },
    drainNpcBoardingResults: () => boarding.drainResults(),
    getSnapshot,
    advance,
    isFinished,
    boardingService,
    hasEscaped: (id) => escapedRecords.has(id),
    tick(seconds, beforePrimaryAttackerReplacement) {
      advance(seconds, beforePrimaryAttackerReplacement);
      return getSnapshot();
    },
  };
}

/** Keep the renderer's primary duel intact while the spectator follows an active pair. */
export function fleetSpectatorView(fleet: ParallelNativeDuelSnapshot) {
  const states = [...fleet.duels, ...fleet.supporters];
  const present = (id: string) => !fleet.escapedShipIds.includes(id);
  const live = states.find(
    (d) =>
      d.winner === null &&
      d.attacker.hullHp > 0 &&
      d.defender.hullHp > 0 &&
      present(d.attacker.id) &&
      present(d.defender.id)
  );
  const focus = live ?? states.reduce((a, b) => (a.elapsedSeconds >= b.elapsedSeconds ? a : b));
  return { focus, elapsedSeconds: fleet.elapsedSeconds, finished: fleet.finished };
}
