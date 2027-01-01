import { warmFieldLocation } from './game-controller-field-simulation-lod';
import { recoverNpcEventField } from './game-controller-npc-event-stocks';
import {
  balancePermanentSalvageStocks,
  permanentSalvageField,
  regionalSalvageResourceIds,
} from './game-controller-salvage-stocks';
import { installNpcWorkPlanning, reviewNpcMiningClaims } from './game-controller-npc-work-planning';
import { balanceAsteroidStocks } from './game-controller-asteroid-stocks';
import {
  advanceFieldWreckLifetime,
  advanceRemainingWreckMotion,
} from './game-controller-field-wreck-lifecycle';
import { measurePerformance } from '../core/performance-diagnostics';
import type { LocalSpaceInstance } from '../core/local-space-types';
import type { SectorNpcState } from '../core/npc-types';
import { groupDuelsBySeed, shouldTickFieldDrone } from './field-combat-tick-index';
import { localFieldDuels } from '../systems/combat/dynamic-fleet-combat';
import { syncMiningCombatField } from '../systems/combat/field-combat-arena';
import { createNpcLocalMiningService } from '../systems/npcs/npc-local-mining-service';
import {
  AsteroidFieldWorld,
  type AsteroidFieldRuntime,
} from '../systems/operations/asteroid-field-world';
import type { ControllerRuntimeContext } from './game-controller-runtime-types';
import type { SalvageField } from '../core/salvage-types';
import type { SalvageSceneOptions } from './game-controller-salvage-types';
import {
  registerNpcAsteroidClaim,
  recordNpcAsteroidTheft,
} from './game-controller-field-miner-events';
import { tickFieldPirates, tickFieldSecurity } from './game-controller-security';
import { bindMiningTraffic, miningTrafficObstacles } from './game-controller-mining-traffic';
import { liveFieldBystanders } from './game-controller-field-traffic';
import type {
  CombatVisualAsteroid,
  StrategicCombatSnapshot,
} from '../systems/combat/strategic-combat-types';

import type { FieldWitness } from '../systems/combat/career-fleet-encounter';
import { droneSeesTarget } from '../systems/operations/asteroid-security-drone';
import { salvageDroneObstacleAsteroids, salvageDroneCanSee } from './game-controller-salvage-drone';
import { backgroundSalvagePatrol, careerSalvageDrone } from './game-controller-salvage-drone-world';

function escortWitness(
  context: ControllerRuntimeContext,
  locationId: string,
  id: string,
  target: Parameters<FieldWitness>[2]
) {
  const mounted = context.state.salvageScene?.getField();
  const salvage =
    mounted?.sourceLocationId === locationId
      ? mounted
      : backgroundSalvagePatrol(context, locationId)?.field;
  const field = fieldWorldFor(context).field(locationId);
  const body = context.economy.localPirates.get(locationId)?.body(id);
  const rocks =
    salvage?.sourceLocationId === locationId
      ? salvageDroneObstacleAsteroids(salvage)
      : field?.instance.asteroids;
  return body && rocks && droneSeesTarget(body.position, target, rocks) ? body : null;
}
export function fieldWitnessFor(
  context: ControllerRuntimeContext | null,
  ...[locationId, npc, target]: Parameters<FieldWitness>
): ReturnType<FieldWitness> {
  if (!context || npc.locationId !== locationId || npc.travel) return null;
  const mounted = context.state.salvageScene?.getField();
  const salvage =
    mounted?.sourceLocationId === locationId
      ? mounted
      : backgroundSalvagePatrol(context, locationId)?.field;
  const field = fieldWorldFor(context).field(locationId);
  if (npc.id.startsWith('security-drone:')) {
    if (npc.id !== 'security-drone:' + locationId) {
      return escortWitness(context, locationId, npc.id, target);
    }
    if (salvage?.sourceLocationId === locationId) {
      const drone = careerSalvageDrone(context, salvage);
      return salvageDroneCanSee(drone, salvage, target) ? drone : null;
    }
    return field?.drone.detect(target, field.instance.asteroids) ? field.drone : null;
  }
  return context.economy.localPirates.get(locationId)?.body(npc.id) ?? null;
}

const fieldWorlds = new WeakMap<ControllerRuntimeContext, AsteroidFieldWorld>();
const lastAsteroidBalanceDay = new WeakMap<ControllerRuntimeContext, number>();

export function balanceDailyAsteroids(
  context: ControllerRuntimeContext,
  fields: AsteroidFieldWorld,
  localId: string | null
): void {
  const simulation = context.economy.simulation;
  const day = simulation.currentDay;
  const previous = lastAsteroidBalanceDay.get(context);
  if (previous !== undefined && day <= previous) return;
  lastAsteroidBalanceDay.set(context, day);
  reviewNpcMiningClaims(context, fields);
  balanceDailySalvage(context, day);
  releaseExpiredEventStocks(context);
  fields.forEachField((field) => {
    const activeTargets = new Set(field.miners.ships.map((ship) => ship.targetAsteroidId));
    balanceAsteroidStocks(simulation, field.instance, (id) => {
      if (field.locationId === localId || activeTargets.has(id)) return false;
      const asteroid = field.instance.asteroids.find((entry) => entry.id === id);
      return !!asteroid && !context.economy.asteroidClaims.claim(field.locationId, asteroid);
    });
  });
}

function releaseExpiredEventStocks(context: ControllerRuntimeContext): void {
  const { simulation, salvageEvents } = context.economy;
  const active = new Set(salvageEvents.active.map((event) => event.id));
  const expired = new Set<string>();
  for (const pool of Object.values(simulation.pools)) {
    for (const sourceId of Object.keys(pool.physicalStocks ?? {})) {
      if (!sourceId.startsWith('["sector-event-field-')) continue;
      const [fieldId] = JSON.parse(sourceId) as [string, string];
      const eventId = fieldId.slice('sector-event-field-'.length);
      if (!active.has(eventId)) expired.add(sourceId);
    }
  }
  for (const sourceId of expired) simulation.releasePhysicalStock(sourceId);
}

function balanceDailySalvage(context: ControllerRuntimeContext, day: number): void {
  const { simulation, wreckClaims } = context.economy;
  const mounted = context.state.salvageScene?.getField();
  for (const location of context.economy.scenario.world.locations) {
    if (!location.activities.salvage) continue;
    if (mounted?.sourceLocationId === location.id) {
      balancePermanentSalvageStocks(simulation, mounted, () => false);
      continue;
    }
    const field = permanentSalvageField(context, location);
    const workers = backgroundSalvagePatrol(context, location.id)?.salvagers.ships ?? [];
    balancePermanentSalvageStocks(
      simulation,
      field,
      (id) =>
        !workers.some((ship) => ship.targetWreckId === id) && !wreckClaims.claim(field.id, id, day)
    );
    wreckClaims.rememberField(field);
  }
}

function installPermanentSalvageEconomy(context: ControllerRuntimeContext): void {
  const { wreckClaims, npcs, npcSalvageEvents } = context.economy;
  npcSalvageEvents.setPhysicalEventRecovery?.((npc, event) =>
    recoverNpcEventField(context, npc, event)
  );
  const locations = context.economy.scenario.world.locations.filter(
    (location) => location.activities.salvage
  );
  for (const location of locations) {
    wreckClaims.rememberField(permanentSalvageField(context, location));
  }
  // The shared local salvage runtime owns extraction at all permanent sites.
  // A registered callback suppresses the economy service's abstract extraction.
  npcs.setPhysicalSalvageWorker(() => {});
  npcs.enablePhysicalDepotVisits();
}

function registerInitialAsteroidStocks(
  context: ControllerRuntimeContext,
  fields: AsteroidFieldWorld
): void {
  fields.forEachField((field) => {
    const pending = new Map<string, number>();
    for (const chunk of field.instance.chunks) {
      const key = JSON.stringify([chunk.sourceAsteroidId, chunk.resourceId]);
      pending.set(key, (pending.get(key) ?? 0) + chunk.amount);
    }
    for (const asteroid of field.instance.asteroids) {
      const sourceId = JSON.stringify([field.locationId, asteroid.id]);
      for (const deposit of asteroid.deposits) {
        const key = JSON.stringify([asteroid.id, deposit.resourceId]);
        context.economy.simulation.registerInitialPhysicalStock(
          deposit.resourceId,
          sourceId,
          deposit.oreRemaining + (pending.get(key) ?? 0)
        );
      }
    }
  });
}

/** Install the already staged field authority instead of generating new ore/NPCs. */
export function bindCareerFieldWorld(
  context: ControllerRuntimeContext,
  fields: AsteroidFieldWorld
): void {
  if (fieldWorlds.has(context)) throw new Error('Field world already installed');
  installPermanentSalvageEconomy(context);
  installNpcWorkPlanning(context, fields, regionalSalvageResourceIds);
  registerInitialAsteroidStocks(context, fields);
  fields.forEachField((field) =>
    balanceAsteroidStocks(context.economy.simulation, field.instance, () => false)
  );
  lastAsteroidBalanceDay.set(context, context.economy.simulation.currentDay);
  fieldWorlds.set(context, fields);
  for (const location of context.economy.scenario.world.locations) {
    const field = fields.field(location.id);
    if (!field) continue;
    bindMiningTraffic(context, field);
    context.economy.securityDrones.set(location.id, field.drone);
    context.economy.localPirates.set(location.id, field.pirates);
  }
}

/** Create once per campaign; world state lives independently of mounted scenes. */
export function fieldWorldFor(
  context: ControllerRuntimeContext,
  initial?: AsteroidFieldRuntime['instance'],
  exerciseLocationId?: string
): AsteroidFieldWorld {
  const previous = fieldWorlds.get(context);
  if (previous) return previous;
  const { economy, state } = context;
  const fields = new AsteroidFieldWorld(
    exerciseLocationId
      ? context.economy.scenario.world.locations.filter(
          (location) => location.id === exerciseLocationId
        )
      : context.economy.scenario.world.locations,
    economy.asteroidClaims,
    (location, instance) =>
      createNpcLocalMiningService({
        locationId: location.id,
        seed: instance.seed,
        width: instance.width,
        height: instance.height,
        get miners() {
          return economy.sectorNpcs.npcs.filter((npc) => npc.job === 'miner');
        },
        dynamicRoster: true,
        getAsteroids: () => instance.asteroids,
        getTrafficObstacles: (id) => miningTrafficObstacles(instance, id),
        initialPosition: (id) => context.fieldExerciseSpawns?.get(id),
        mine: (npc, resourceId, requested, asteroidId) =>
          economy.npcs.mineLocal(
            npc,
            resourceId,
            requested,
            asteroidId ? JSON.stringify([location.id, asteroidId]) : undefined
          ),
        fundMiningBonus: (asteroidId, id, amount) =>
          economy.simulation.fundPhysicalStock(
            id,
            JSON.stringify([location.id, asteroidId]),
            amount
          ),
        onAsteroidScanned: (npc, asteroid) =>
          registerNpcAsteroidClaim(context, location, npc, asteroid),
        onAsteroidMined: (npc, asteroid, resourceId, amount) =>
          recordNpcAsteroidTheft(context, location, npc, asteroid, resourceId, amount),
        depart: (npc) => economy.npcs.dispatchLoadedWorker(npc),
        getPlayerShip: () => state.activeShip,
        getPlayerShieldActive: () => (state.localSpace?.getSnapshot().shield.currentHp ?? 1) > 0,
        getPlayerShipState: () => {
          // The duel owns the player pose and collisions during embedded combat.
          if (state.embeddedCombat === 'local-space') return undefined;
          const scene = state.localSpace?.getSnapshot().instance;
          return scene?.sourceLocationId === location.id ? scene.ship : undefined;
        },
      }),
    undefined,
    undefined,
    initial
  );
  if (!exerciseLocationId) {
    installPermanentSalvageEconomy(context);
    installNpcWorkPlanning(context, fields, regionalSalvageResourceIds);
  }
  registerInitialAsteroidStocks(context, fields);
  lastAsteroidBalanceDay.set(context, context.economy.simulation.currentDay);
  fieldWorlds.set(context, fields);
  for (const location of context.economy.scenario.world.locations) {
    const field = fields.field(location.id);
    if (!field) continue;
    bindMiningTraffic(context, field);
    economy.securityDrones.set(location.id, field.drone);
    const npc = economy.sectorNpcs.npcs.find(
      (entry) => entry.id === 'security-drone:' + location.id
    );
    field.drone.syncAvailability(npc);
    economy.localPirates.set(location.id, field.pirates);
  }
  return fields;
}

export function salvageCombatWreckSyncOptions(
  context: ControllerRuntimeContext
): Pick<
  SalvageSceneOptions,
  'onLeaveField' | 'onSyncCombatWrecks' | 'onCombatTrafficImpulses' | 'onCombatBystanders'
> {
  const sync = (field: SalvageField): void =>
    fieldWorldFor(context).reconcileCombatWrecks(field.sourceLocationId, field.wrecks);
  return {
    onLeaveField: sync,
    onSyncCombatWrecks: sync,
    onCombatTrafficImpulses: (field, bodies) =>
      context.engagements.syncFieldCombatTraffic?.(field.sourceLocationId, field.seed, bodies),
    onCombatBystanders: (field, bystanders) =>
      context.engagements.fieldCombat?.(field.sourceLocationId, field.seed, bystanders),
  };
}

/** NPC versus NPC duels have one PvP movement authority; mirror those poses
 * into the local world so civilians never freeze at the combat start point.
 */
function syncNpcDuelFieldPoses(
  context: ControllerRuntimeContext,
  field: AsteroidFieldRuntime,
  duels: readonly StrategicCombatSnapshot[]
): void {
  for (const duel of duels) {
    for (const combatant of [duel.attacker, duel.defender]) {
      const npc = context.economy.sectorNpcs.npcs.find((entry) => entry.id === combatant.id);
      if (npc?.locationId !== field.locationId) continue;
      if (combatant.hullHp <= 0 && npc.hullHp > 0) continue;
      field.miners.syncCombatPose(
        combatant.id,
        combatant.position,
        combatant.headingRadians,
        combatant.velocity,
        combatant
      );
      field.pirates.syncCombatPose(
        combatant.id,
        combatant.position,
        combatant.headingRadians,
        combatant.velocity,
        combatant
      );
      if (combatant.id === 'security-drone:' + field.locationId) {
        field.drone.syncCombatPose(
          combatant.position,
          combatant.headingRadians,
          combatant.velocity,
          combatant.hullHp > 0,
          combatant
        );
      }
    }
  }
}

function syncCombatWreckPoses(
  field: AsteroidFieldRuntime,
  bodies: ReadonlyMap<string, CombatVisualAsteroid>
): void {
  for (const wreck of field.combatWrecks) {
    const body = bodies.get(wreck.id);
    if (!body) continue;
    wreck.position = { ...body.position };
    wreck.driftVelocity = { ...body.velocity };
    wreck.rotation = body.rotation;
    if (body.rotation3d) wreck.rotation3d = { ...body.rotation3d };
    if (wreck.spin3d)
      Object.assign(wreck.spin3d, { z: body.physics?.angularVelocity ?? body.angularVelocity });
  }
}

function setFieldBystanders(
  context: ControllerRuntimeContext,
  field: AsteroidFieldRuntime,
  playerShip?: LocalSpaceInstance['ship']
): void {
  const bystanders = liveFieldBystanders(field.instance, playerShip ? undefined : 'player');
  context.engagements.fieldCombat?.(field.locationId, field.instance.seed, bystanders);
}

function syncFinishedFieldPoses(
  context: ControllerRuntimeContext,
  fieldWorld: AsteroidFieldWorld,
  finished: ReadonlyMap<number, StrategicCombatSnapshot[]>
): void {
  if (finished.size === 0) return;
  fieldWorld.forEachField((field) => {
    const duels = finished.get(field.instance.seed);
    if (duels) syncNpcDuelFieldPoses(context, field, duels);
  });
}

/** All field operations advance on the campaign clock, not only during local rendering. */
export function advanceControllerFieldWorld(
  context: ControllerRuntimeContext,
  deltaSeconds: number
): void {
  const scene = context.state.localSpace?.getSnapshot();
  const localId =
    context.state.mode === 'local-space' ? (scene?.instance.sourceLocationId ?? null) : null;
  const combat =
    context.state.embeddedCombat === 'local-space'
      ? (context.engagements.activePlayerCombat()?.getSnapshot() ?? null)
      : null;
  const background = context.engagements.activeNpcCombatSnapshots?.() ?? [];
  const fleet = combat ? context.engagements.activePlayerFleet?.()?.getSnapshot() : null;
  const finished = context.engagements.finishedFieldCombatSnapshots();
  const localDuels = localFieldDuels(background, fleet);
  const fieldWorld = fieldWorldFor(context);
  const finishedBySeed = groupDuelsBySeed(finished);
  const backgroundBySeed = groupDuelsBySeed(background);
  const localBySeed = groupDuelsBySeed(localDuels);
  syncFinishedFieldPoses(context, fieldWorld, finishedBySeed);
  balanceDailyAsteroids(context, fieldWorld, localId);
  advanceFieldWreckLifetime(context, fieldWorld, deltaSeconds);
  const combatLocations = new Set<string>();
  for (const duel of background) {
    if (duel.arena.backdropSeed === undefined) continue;
    const npc = context.economy.sectorNpcs.npcs.find((entry) => entry.id === duel.attacker.id);
    if (npc) combatLocations.add(npc.locationId);
  }
  const advanceField = (field: AsteroidFieldRuntime, seconds: number) => {
    const activeCombat = field.locationId === localId ? combat : null;
    const fieldCombat =
      activeCombat ?? context.engagements.fieldCombat?.(field.locationId, field.instance.seed);
    if (fieldCombat) {
      combatLocations.add(field.locationId);
      const bodies = new Map((fieldCombat.arena.asteroids ?? []).map((body) => [body.id, body]));
      syncMiningCombatField(field.instance.asteroids, bodies);
      syncCombatWreckPoses(field, bodies);
      fieldWorld.refreshCombatWreckPhysics(field.locationId);
      fieldWorld.reconcileCombatWrecks(
        field.locationId,
        field.combatWrecks.filter((wreck) => bodies.has(wreck.id))
      );
    }
    if (activeCombat) {
      context.state.localSpace?.syncCombatPose(
        activeCombat.attacker.position,
        activeCombat.attacker.headingRadians,
        activeCombat.attacker.velocity,
        activeCombat.attacker,
        activeCombat.attacker
      );
    }
    const grouped = (activeCombat ? localBySeed : backgroundBySeed).get(field.instance.seed) ?? [];
    const duels = activeCombat && !fleet ? [...grouped, activeCombat] : grouped;
    const finishedHere = finishedBySeed.get(field.instance.seed) ?? [];
    syncNpcDuelFieldPoses(context, field, duels);
    const defenderId = activeCombat?.defender.id;
    measurePerformance('sim.field.miners', () => field.miners.tick(seconds, defenderId));
    measurePerformance('sim.field.pirates', () =>
      tickFieldPirates(context, seconds, field, defenderId)
    );
    // The combat engine owns drone motion while it is fighting.
    // A second patrol tick would jump its sprite away from the hitbox.
    if (shouldTickFieldDrone(field.locationId, activeCombat, finishedHere, duels)) {
      measurePerformance('sim.field.security', () => tickFieldSecurity(context, seconds, field));
    }
    if (fieldCombat) {
      context.engagements.syncFieldCombatTraffic?.(field.locationId, field.instance.seed, [
        ...field.instance.asteroids,
        ...fieldWorld.combatWreckPhysicsBodies(field.locationId),
      ]);
      setFieldBystanders(
        context,
        field,
        !activeCombat && field.locationId === localId ? scene?.instance.ship : undefined
      );
    }
  };
  fieldWorld.tick(deltaSeconds, localId, advanceField, warmFieldLocation(context));
  advanceRemainingWreckMotion(context, fieldWorld, deltaSeconds, localId, combatLocations);
}

function activeFieldContact(context: ControllerRuntimeContext | null, npc: SectorNpcState) {
  if (!context || npc.travel) return false;
  // Both the primary drone and its escort belong to the local field runtime.
  if (
    npc.id.startsWith('security-drone:') &&
    context.economy.scenario.world.locations.some(
      (location) =>
        location.id === npc.locationId && (location.activities.mine || location.activities.salvage)
    )
  ) {
    return true;
  }
  if (npc.id === 'security-drone:' + npc.locationId) return true;
  if (backgroundSalvagePatrol(context, npc.locationId)) return true;
  if (context.state.mode !== 'local-space' && context.state.mode !== 'salvage-space') return false;
  return npc.locationId === context.navigation.getSnapshot().currentLocationId;
}

export function fieldEngagementHooks(get: () => ControllerRuntimeContext | null) {
  return {
    fieldOwnsContact: (npc: SectorNpcState) => activeFieldContact(get(), npc),
    fieldWitness: (...args: Parameters<FieldWitness>) => fieldWitnessFor(get(), ...args),
  };
}
