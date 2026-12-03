import type { StrategicCombatSnapshot } from '../systems/combat/strategic-combat-types';
import type { SectorNpcState } from '../core/npc-types';
import type { WorldPoint } from '../core/world-types';
import type { SalvageField } from '../core/salvage-types';
import { createDuelField, DUEL_MAPS } from '../systems/combat/duel-arena-presets';
import {
  advanceSalvageContainerDrift,
  salvageFieldPhysicsBodies,
  syncSalvagePhysicsContacts,
} from '../systems/salvage/salvage-container-motion';
import { FIELD_EXIT_RADIUS, seededLocalGate } from '../core/local-space-exit';
import { shipFlightBounds } from '../core/ship-flight-physics';
import { boundedSimulationStep, LOCAL_PHYSICS_STEP_SECONDS } from '../core/simulation-step';
import { shipShieldFootprint, shipShieldGeometry } from '../core/ship-contact-geometry';
import { resolveLocalWreckContacts } from '../systems/local-space/local-space-wreck-contacts';
import { generateMiningSpace, planPointRouteAsync } from '../systems/local-space';
import {
  workPointFromDirection,
  workSurfaceDistance,
} from '../systems/local-space/local-space-work-geometry';
import { advancePositionKeeping } from '../systems/local-space/local-space-station-keeping';
import { endTrafficLeg, registerTrafficPose } from '../systems/navigation/field-traffic-priority';
import {
  fieldTrafficObstacles,
  trafficRouteBodies,
} from '../systems/navigation/field-traffic-obstacles';
import { solidFieldRockObstacles } from '../systems/local-space/local-asteroid-footprint';
import { bindLiveFieldShips, fieldShipContactResolver } from './game-controller-field-traffic';
import { clearCombatSpawn } from '../systems/combat/combat-field-spawns';
import {
  miningFieldCombatArena,
  salvageFieldCombatArena,
  syncMiningCombatField,
  syncSalvageCombatField,
} from '../systems/combat/field-combat-arena';
import {
  createStrategicCombatService,
  type StrategicCombatService,
} from '../systems/combat/strategic-combat-service';
import { npcCombatant } from '../systems/combat/npc-combatant-setup';
import { controllerPlayerCombatant } from './game-controller-ship-service';
import {
  createLocalNpcPhysicalPose,
  localNpcFlightPerformance,
} from '../systems/npcs/npc-local-physical-pose';
import { moveFieldShip, type FieldRouteShip } from '../systems/navigation/field-ship-routing';

import { getShipDefinition, resolveShipRuntimeSetup } from '../systems/ships';
import {
  npcRefusesPatrolStop,
  scanPlayerPatrolCargo,
  settlePlayerPatrolCargo,
} from '../systems/economy/npc-smuggling-inspection';
import { economyResourceById, isIllegalResource } from '../data/economy/economy-resources';
import {
  createLocalSpaceViewModel,
  type LocalSpaceViewModel,
} from '../features/local-space/local-space-view-model';
import { createMiningLocalSpace } from './game-controller-mining';
import type { ControllerRuntimeContext } from './game-controller-runtime-types';

interface PatrolContact {
  readonly npc: SectorNpcState;
  readonly salvage: SalvageField | null;
  readonly definition: NonNullable<ReturnType<typeof getShipDefinition>>;
  readonly pose: FieldRouteShip;
  readonly gate: WorldPoint;
  readonly performance: ReturnType<typeof localNpcFlightPerformance>;
  readonly range: number;
  readonly radius: number;
  readonly skill: number;
  scanning: boolean;
  scanApproach: boolean;
  scanPlanning: boolean;
  departurePlanning: boolean;
  radioSeconds: number;
  radioMessage: string;
  readonly stopRange: number;
  departed: boolean;
  result: string | null;
  stage:
    | 'approaching'
    | 'refused'
    | 'warning'
    | 'resisting'
    | 'stopping'
    | 'stopped'
    | 'combat'
    | 'released';
  hold: WorldPoint | null;
  warning: StrategicCombatService | null;
}

const contacts = new WeakMap<ControllerRuntimeContext, PatrolContact>();

export function patrolLocalActive(c: ControllerRuntimeContext): boolean {
  return contacts.has(c);
}

export function destroyPatrolLocal(c: ControllerRuntimeContext): void {
  if (!contacts.has(c)) return;
  c.economy.patrol.cancelInspection();
  contacts.delete(c);
}

/** Use the existing PvP field presets with the ordinary local scene and exit. */
export function preparePatrolLocal(c: ControllerRuntimeContext, npc: SectorNpcState): boolean {
  const definition = getShipDefinition(npc.shipId);
  if (!definition || contacts.has(c)) return false;
  const ship = c.state.activeShip;
  const runtime = { ...c.crew.runtimeOptions(ship), installed: c.loadouts.get(ship) };
  const setup = resolveShipRuntimeSetup(ship, runtime);
  const seed = (Date.now() + ++c.state.visitCounter * 2654435761) >>> 0;
  const locationId = 'patrol-inspection:' + npc.id;
  const field = createDuelField(DUEL_MAPS[seed % DUEL_MAPS.length]!.id, seed, locationId);
  const instance = field.mining ?? generateMiningSpace(locationId, seed, undefined, 'empty');
  const gate = seededLocalGate(instance.width, instance.height, seed);
  const arena = field.arena;
  instance.ship.position = clearCombatSpawn(arena, gate);
  const spawn = clearCombatSpawn(
    arena,
    { x: instance.width - gate.x, y: instance.height - gate.y },
    gate
  );
  const heading = Math.atan2(gate.y - spawn.y, gate.x - spawn.x);
  const performance = localNpcFlightPerformance(npc, 100);
  const pose = createLocalNpcPhysicalPose(spawn, heading, performance.combatSpeed);
  const radius = shipShieldFootprint(definition, spawn, heading).radius;
  const playerRadius = shipShieldFootprint(ship, gate, heading).radius;
  const contact: PatrolContact = {
    npc,
    salvage: field.salvage,
    definition,
    pose,
    gate,
    performance,
    radius,
    range: workSurfaceDistance(radius, Math.max(120, playerRadius + 40)),
    skill: setup.sensorCrewSkill,
    scanning: false,
    scanApproach: false,
    scanPlanning: false,
    departurePlanning: true,
    radioSeconds: 0,
    radioMessage: '',
    stopRange: 1800,
    departed: false,
    result: null,
    stage: 'approaching',
    hold: null,
    warning: null,
  };
  contacts.set(c, contact);
  c.state.localSpaceSeed = seed;
  c.state.localSpace = createMiningLocalSpace(
    ship,
    seed,
    c.economy.mining,
    { id: instance.sourceLocationId },
    runtime,
    c.shipOperations.snapshot(ship, setup.hullMaxHp).hullHp,
    (message) => c.systemLog.write(message),
    undefined,
    undefined,
    instance,
    {
      getTrafficObstacles: () => fieldTrafficObstacles(instance, 'player'),
      ...(field.salvage && {
        additionalObstacles: () => salvageFieldPhysicsBodies(field.salvage!),
        onAdditionalObstacleContact: () => syncSalvagePhysicsContacts(field.salvage!),
      }),
    }
  );
  registerTrafficPose(instance.ship, 'player', false, instance);
  registerTrafficPose(pose, npc.id, false, instance, true);
  bindLiveFieldShips(instance, () => [
    {
      id: 'player',
      ship,
      pose: instance.ship,
      fixed: false,
      shieldActive: (c.state.localSpace?.getSnapshot().shield.currentHp ?? 0) > 0,
      bounds: instance,
    },
    ...(contact.departed
      ? []
      : [{ id: npc.id, ship: definition, pose, fixed: false, bounds: instance }]),
  ]);
  c.state.localNpcMining = null;
  c.state.selectedNpcId = null;
  c.navigation.stopPursuit();
  void prepareDepartureRoute(c, contact);
  return true;
}

/** Plan the first NPC leg off the render thread; the existing field autopilot owns all motion. */
async function prepareDepartureRoute(
  c: ControllerRuntimeContext,
  contact: PatrolContact
): Promise<void> {
  const instance = c.state.localSpace?.getSnapshot().instance;
  if (!instance) {
    contact.departurePlanning = false;
    return;
  }
  try {
    const plan = await planPointRouteAsync({
      start: contact.pose.position,
      target: contact.gate,
      asteroids: [
        ...instance.asteroids,
        ...(contact.salvage ? salvageFieldPhysicsBodies(contact.salvage) : []),
        ...trafficRouteBodies(fieldTrafficObstacles(instance, contact.npc.id)),
      ],
      clearance: contact.radius,
      width: instance.width,
      height: instance.height,
    });
    if (contacts.get(c) !== contact || contact.hold || contact.departed) return;
    if (plan.route.length >= 2 && !plan.compromised)
      contact.pose.routeState = { target: { ...contact.gate }, points: plan.route, index: 1 };
  } catch {
    // The normal field-route lifecycle can retry if the worker is unavailable.
  } finally {
    contact.departurePlanning = false;
  }
}

function inRange(c: ControllerRuntimeContext, contact: PatrolContact): boolean {
  const position = c.state.localSpace?.getSnapshot().instance.ship.position;
  return Boolean(
    position &&
    !contact.departed &&
    Math.hypot(position.x - contact.pose.position.x, position.y - contact.pose.position.y) <=
      contact.range
  );
}

function contactDistance(c: ControllerRuntimeContext, contact: PatrolContact): number {
  const position = c.state.localSpace?.getSnapshot().instance.ship.position;
  return position
    ? Math.hypot(position.x - contact.pose.position.x, position.y - contact.pose.position.y)
    : Infinity;
}

/** One approach to the stopped contact using the same asynchronous point-route planner. */
export async function startPatrolLocalScan(c: ControllerRuntimeContext): Promise<void> {
  const contact = contacts.get(c);
  const space = c.state.localSpace;
  if (
    !contact ||
    !space ||
    contact.stage !== 'stopped' ||
    contact.result ||
    contact.scanning ||
    contact.scanApproach ||
    c.state.selectedNpcId !== contact.npc.id ||
    !space.getSnapshot().scanAvailable ||
    !c.economy.patrol.canInspect(contact.npc.id)
  )
    return;
  space.scanClock.resetShort();
  contact.scanApproach = true;
  if (inRange(c, contact) && !space.getSnapshot().navigationTarget) {
    contact.scanApproach = false;
    contact.scanning = true;
    return;
  }
  const position = space.getSnapshot().instance.ship.position;
  const center = contact.pose.position;
  const direction = { x: position.x - center.x, y: position.y - center.y };
  const point = workPointFromDirection(center, 0, contact.range - 16, direction);
  contact.scanPlanning = true;
  let plan: Awaited<ReturnType<typeof planPointRouteAsync>>;
  try {
    plan = await planPointRouteAsync(space.getPointRouteOptions(point));
  } catch {
    contact.scanApproach = false;
    c.systemLog.write('SCAN > ANFLUGPLANUNG FEHLGESCHLAGEN');
    return;
  } finally {
    contact.scanPlanning = false;
  }
  if (contacts.get(c) !== contact || c.state.localSpace !== space || !contact.scanApproach) return;
  if (contact.stage !== 'stopped' || contact.departed || plan.route.length < 2) {
    contact.scanApproach = false;
    c.systemLog.write('SCAN > ANFLUG NICHT MÖGLICH · ERNEUT VERSUCHEN');
    return;
  }
  space.startNavigation(plan.route[plan.route.length - 1]!, plan.route);
}

export function cancelPatrolLocalScan(c: ControllerRuntimeContext): void {
  const contact = contacts.get(c);
  if (!contact) return;
  contact.scanning = false;
  contact.scanApproach = false;
  c.state.localSpace?.scanClock.resetShort();
}

function settle(c: ControllerRuntimeContext, contact: PatrolContact): string {
  const npc = contact.npc;
  if (c.economy.patrol.inspectionTarget() !== npc.id || !c.economy.patrol.canInspect(npc.id))
    return 'KONTROLLAUFTRAG NICHT MEHR GÜLTIG';
  const evidence = scanPlayerPatrolCargo(npc, contact.skill);
  const legal = Object.entries(npc.cargo)
    .filter(([id, quantity]) => quantity > 0 && !isIllegalResource(id))
    .map(([id, quantity]) => (economyResourceById(id)?.name ?? id) + ': ' + quantity + ' t');
  const illegal = evidence.map(
    (entry) =>
      'VERBOTEN · ' + (economyResourceById(entry.id)?.name ?? entry.id) + ': ' + entry.qty + ' t'
  );
  const result = settlePlayerPatrolCargo(npc, evidence, (id, amount) => {
    const pool = c.economy.simulation.pools[id];
    if (pool) pool.recordedLosses += amount;
  });
  const reward = c.economy.patrol.recordInspection(npc.id, result.finePaid);
  const detail =
    result.outcome === 'clear'
      ? 'KEIN BEFUND'
      : result.confiscated + ' t BESCHLAGNAHMT · GELDSTRAFE ' + result.finePaid + ' CR';
  return (
    detail +
    ' · PRÄMIE ' +
    reward +
    ' CR · ' +
    ([...legal, ...illegal].join(' / ') || 'KEINE FRACHT')
  );
}

function requestStop(c: ControllerRuntimeContext, contact: PatrolContact, warned: boolean): void {
  contact.radioSeconds = 2.5;
  contact.radioMessage = 'SICHERHEITSPATROUILLE · ANTRIEB STOPPEN UND KONTROLLE ERMÖGLICHEN';
  c.systemLog.write('FUNK > ' + contact.radioMessage);
  if (npcRefusesPatrolStop(contact.npc)) {
    contact.stage = warned ? 'resisting' : 'refused';
    c.systemLog.write('FUNK > ' + contact.npc.name + ' · ANHALTEBEFEHL IGNORIERT');
    return;
  }
  contact.stage = 'stopping';
  contact.hold = { ...contact.pose.position };
  endTrafficLeg(contact.pose);
  c.systemLog.write('FUNK > ' + contact.npc.name + ' · BESTÄTIGT · BREMSE AB');
}

function selectedContact(c: ControllerRuntimeContext): PatrolContact | null {
  const contact = contacts.get(c);
  return contact &&
    !contact.departed &&
    !contact.result &&
    c.state.selectedNpcId === contact.npc.id &&
    c.economy.patrol.inspectionTarget() === contact.npc.id &&
    c.economy.patrol.snapshot().mandate
    ? contact
    : null;
}

export function orderPatrolStop(c: ControllerRuntimeContext): void {
  const contact = selectedContact(c);
  if (contact?.stage !== 'approaching') return;
  if (contactDistance(c, contact) > contact.stopRange) {
    c.systemLog.write('FUNK > KONTROLLZIEL AUSSERHALB DER FUNKREICHWEITE');
    return;
  }
  requestStop(c, contact, false);
}

export function patrolCombatTarget(c: ControllerRuntimeContext, id: string) {
  const contact = selectedContact(c);
  return contact?.npc.id === id && contact.stage === 'resisting' ? contact.pose : null;
}

/** The same field bodies are handed to the native combat engine. */
export function patrolCombatArena(c: ControllerRuntimeContext) {
  const contact = contacts.get(c);
  const space = c.state.localSpace;
  if (!contact || !space) return null;
  const { instance } = space.getSnapshot();
  const arena = miningFieldCombatArena(instance, space.getShipWorldVelocity());
  return {
    ...arena,
    ...(contact.salvage && salvageFieldCombatArena(contact.salvage)),
    exitPoint: contact.gate,
  };
}

export function firePatrolWarning(c: ControllerRuntimeContext): void {
  const contact = selectedContact(c);
  const space = c.state.localSpace;
  if (!contact || !space || contact.stage !== 'refused') return;
  const defender = npcCombatant(contact.npc);
  if (!defender) return;
  const arena = patrolCombatArena(c);
  if (!arena) return;
  const warning = createStrategicCombatService(
    controllerPlayerCombatant(c.state, c.crew, c.loadouts, c.shipOperations),
    defender,
    space.getSnapshot().instance.seed,
    {
      ...arena,
      defenderPosition: contact.pose.position,
      defenderHeadingRadians: contact.pose.headingRadians,
      defenderVelocity: contact.pose.velocity,
      exitPoint: contact.gate,
    }
  );
  if (!warning.fireWarningShot?.('attacker')) {
    c.systemLog.write(
      'WAFFEN > WARNSCHUSS NICHT MÖGLICH · REICHWEITE, FEUERWINKEL UND WAFFE PRÜFEN'
    );
    return;
  }
  contact.warning = warning;
  contact.stage = 'warning';
  c.systemLog.write('WAFFEN > WARNSCHUSS ABGEGEBEN');
}

function advanceWarning(c: ControllerRuntimeContext, contact: PatrolContact, dt: number): void {
  const warning = contact.warning;
  if (!warning) return;
  warning.advanceWarningShot?.(dt);
  const frame = warning.getSnapshot();
  if (frame.elapsedSeconds < 2 || frame.projectiles.length || frame.beams.length) return;
  contact.warning = null;
  requestStop(c, contact, true);
}

function advanceContact(c: ControllerRuntimeContext, contact: PatrolContact, dt: number): boolean {
  const space = c.state.localSpace!;
  const { instance } = space.getSnapshot();
  const bounds = shipFlightBounds(instance.width, instance.height);
  if (contact.hold) {
    advancePositionKeeping(contact.pose, contact.hold, dt, contact.performance, 2, 1, bounds);
    if (contact.stage === 'stopping' && contact.pose.speed <= 1) contact.stage = 'stopped';
    return false;
  }
  if (contact.departurePlanning) return false;
  return moveFieldShip(
    contact.pose,
    contact.gate,
    contact.performance.combatSpeed,
    dt,
    [
      ...solidFieldRockObstacles([
        ...instance.asteroids,
        ...(contact.salvage ? salvageFieldPhysicsBodies(contact.salvage) : []),
      ]),
      ...fieldTrafficObstacles(instance, contact.npc.id),
    ],
    contact.radius,
    contact.performance,
    bounds,
    { radius: FIELD_EXIT_RADIUS }
  );
}

export function tickPatrolLocal(c: ControllerRuntimeContext, seconds: number): void {
  const contact = contacts.get(c);
  const space = c.state.localSpace;
  if (!contact || !space) return;
  const dt = boundedSimulationStep(seconds, LOCAL_PHYSICS_STEP_SECONDS);
  if (contact.salvage) advanceSalvageContainerDrift(contact.salvage, dt);
  if (contact.departed) return;
  contact.radioSeconds = Math.max(0, contact.radioSeconds - dt);
  const arrived = advanceContact(c, contact, dt);
  const instance = space.getSnapshot().instance;
  resolveLocalWreckContacts(
    contact.pose,
    contact.pose.velocity,
    instance.asteroids,
    contact.salvage ? salvageFieldPhysicsBodies(contact.salvage) : [],
    shipShieldGeometry(contact.definition),
    contact.definition.nominalLengthMeters,
    () => {
      if (contact.salvage) syncSalvagePhysicsContacts(contact.salvage);
    }
  );
  fieldShipContactResolver(instance, 'player', (impact) =>
    space.applyExternalCollision(impact)
  )?.();
  if (arrived || contact.npc.hullHp <= 0 || contact.npc.retiredUntilDay !== undefined) {
    contact.departed = true;
    cancelPatrolLocalScan(c);
    if (!contact.result) {
      c.economy.patrol.cancelInspection();
      c.systemLog.write('PATROUILLE > KONTROLLZIEL ENTWISCHT');
    }
    return;
  }
  advanceWarning(c, contact, dt);
  if (contact.scanApproach && !contact.scanPlanning && !space.getSnapshot().navigationTarget) {
    contact.scanApproach = false;
    if (inRange(c, contact)) contact.scanning = true;
    else c.systemLog.write('SCAN > ANFLUG BEENDET · ZIEL AUSSER REICHWEITE');
  }
  if (!contact.scanning) return;
  if (!space.scanClock.advanceShortTime(dt, inRange(c, contact))) return;
  contact.result = settle(c, contact);
  contact.stage = 'released';
  contact.hold = null;
  cancelPatrolLocalScan(c);
  c.systemLog.write('PATROUILLE > ' + contact.npc.name + ' · ' + contact.result);
}

export function markPatrolCombatStarted(c: ControllerRuntimeContext, id: string): void {
  const contact = contacts.get(c);
  if (contact?.npc.id === id) contact.stage = 'combat';
}

export function resolvePatrolCombat(
  c: ControllerRuntimeContext,
  snapshot: StrategicCombatSnapshot
): boolean {
  const contact = contacts.get(c);
  if (!contact || contact.npc.id !== snapshot.defender.id) return false;
  if (contact.salvage) syncSalvageCombatField(contact.salvage, snapshot);
  else if (snapshot.arena.asteroids && c.state.localSpace)
    syncMiningCombatField(
      c.state.localSpace.getSnapshot().instance.asteroids,
      new Map(snapshot.arena.asteroids.map((body) => [body.id, body]))
    );
  if (snapshot.defender.hullHp <= 0 && snapshot.attacker.hullHp > 0) {
    const reward = c.economy.patrol.recordInspection(contact.npc.id, 0);
    contact.result = 'KONTROLLWIDERSTAND BEENDET · ZIEL ZERSTÖRT · PRÄMIE ' + reward + ' CR';
  } else {
    contact.result = 'KONTROLLAUFTRAG BEENDET · ZIEL NICHT KONTROLLIERT';
    c.economy.patrol.cancelInspection();
  }
  contact.departed = true;
  c.systemLog.write('PATROUILLE > ' + contact.result);
  return true;
}

export function patrolLocalModel(c: ControllerRuntimeContext): LocalSpaceViewModel | null {
  const contact = contacts.get(c);
  const space = c.state.localSpace;
  if (!contact || !space) return null;
  const { npc, definition, pose } = contact;
  const model = createLocalSpaceViewModel(
    space.getSnapshot(),
    c.state.activeShip,
    'FREIRAUM // SCHIFFSKONTROLLE',
    contact.departed
      ? []
      : [
          {
            id: npc.id,
            name: npc.name,
            position: pose.position,
            headingRadians: pose.headingRadians,
            speed: pose.speed,
            turnRateRadiansPerSecond: pose.turnRateRadiansPerSecond,
            angularThrust: pose.angularThrust,
            lateralThrust: pose.lateralThrust,
            longitudinalThrust: pose.longitudinalThrust,
            phase: 'exiting',
            targetAsteroidId: null,
            laserActive: false,
            nominalLengthMeters: definition.nominalLengthMeters,
            spriteUrl: definition.sprite.assetUrl,
            spriteAspectRatio: definition.sprite.widthPx / definition.sprite.heightPx,
            hardpoints: definition.sprite.hardpoints,
          },
        ],
    c.state.selectedNpcId,
    c.state.embeddedCombat === 'local-space'
      ? (c.engagements.activePlayerCombat()?.getSnapshot() ?? null)
      : null
  );
  return {
    ...model,
    miningAvailable: false,
    ...(contact.radioSeconds > 0 && {
      radioOrder: { progress: 1 - contact.radioSeconds / 2.5, message: contact.radioMessage },
    }),
    ...(contact.salvage && { salvageScenery: contact.salvage }),
    fleet: c.engagements.activePlayerFleet?.()?.getSnapshot() ?? null,
    npcCombats: contact.warning ? [contact.warning.getSnapshot()] : [],
    shortRangeScanProgress: contact.scanning
      ? space.scanClock.shortProgress(true)
      : model.shortRangeScanProgress,
    ...(contact.scanning && { scanContact: { position: pose.position, radius: contact.radius } }),
    contactInspection: {
      targetId: npc.id,
      inRange: inRange(c, contact),
      active: contact.scanning || contact.scanApproach,
      approaching: contact.scanApproach,
      stopInRange: contactDistance(c, contact) <= contact.stopRange,
      stopRange: contact.stopRange,
      result: contact.result,
      departed: contact.departed,
      stage: contact.stage,
    },
  };
}
