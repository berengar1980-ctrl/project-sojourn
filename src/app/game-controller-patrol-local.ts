import type { StrategicCombatSnapshot } from '../systems/combat/strategic-combat-types';
import {
  advanceSalvageContainerDrift,
  salvageFieldPhysicsBodies,
  syncSalvagePhysicsContacts,
} from '../systems/salvage/salvage-container-motion';
import { FIELD_EXIT_RADIUS } from '../core/local-space-exit';
import { shipFlightBounds, turnShipTowardHeading } from '../core/ship-flight-physics';
import { boundedSimulationStep, LOCAL_PHYSICS_STEP_SECONDS } from '../core/simulation-step';
import { shipShieldGeometry } from '../core/ship-contact-geometry';
import { resolveLocalWreckContacts } from '../systems/local-space/local-space-wreck-contacts';
import { planPointRouteAsync } from '../systems/local-space';
import { workPointFromDirection } from '../systems/local-space/local-space-work-geometry';
import { advancePositionKeeping } from '../systems/local-space/local-space-station-keeping';
import { endTrafficLeg } from '../systems/navigation/field-traffic-priority';
import { fieldTrafficObstacles } from '../systems/navigation/field-traffic-obstacles';
import { solidFieldRockObstacles } from '../systems/local-space/local-asteroid-footprint';
import { fieldShipContactResolver } from './game-controller-field-traffic';
import {
  miningFieldCombatArena,
  salvageFieldCombatArena,
  syncMiningCombatField,
  syncSalvageCombatField,
} from '../systems/combat/field-combat-arena';
import { createStrategicCombatService } from '../systems/combat/strategic-combat-service';
import { npcCombatant } from '../systems/combat/npc-combatant-setup';
import { controllerPlayerCombatant } from './game-controller-ship-service';
import { moveFieldShip } from '../systems/navigation/field-ship-routing';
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
import { contacts, type PatrolContact } from './game-controller-patrol-field';
import type { ControllerRuntimeContext } from './game-controller-runtime-types';

export {
  destroyPatrolLocal,
  patrolLocalActive,
  preparePatrolLocal,
} from './game-controller-patrol-field';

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

function scanAlreadyActive(contact: PatrolContact): boolean {
  return contact.scanning || contact.scanApproach || contact.scanPlanning;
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
    scanAlreadyActive(contact) ||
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
  if (
    contact.stage !== 'stopped' ||
    contact.departed ||
    plan.compromised ||
    plan.route.length < 2
  ) {
    contact.scanApproach = false;
    c.systemLog.write('SCAN > ANFLUG NICHT MÖGLICH · ERNEUT VERSUCHEN');
    return;
  }
  space.startNavigation(plan.route[plan.route.length - 1]!, plan.route);
}

export function cancelPatrolLocalScan(c: ControllerRuntimeContext): void {
  const contact = contacts.get(c);
  if (!contact) return;
  if (contact.scanApproach) c.state.localSpace?.cancelNavigation();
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
    useFieldBounds: true,
    exitPoint: contact.gate,
  };
}

export function firePatrolWarning(c: ControllerRuntimeContext): void {
  const contact = selectedContact(c);
  if (!contact || contact.stage !== 'refused') return;
  const setup = controllerPlayerCombatant(c.state, c.crew, c.loadouts, c.shipOperations);
  if (!frontWeaponRange(setup)) {
    c.systemLog.write('WAFFEN > KEINE FRONTWAFFE INSTALLIERT');
    return;
  }
  contact.stage = 'warning';
  contact.warningFired = false;
  contact.warningRetry = 0;
  c.systemLog.write('WAFFEN > ANFLUG FÜR WARNSCHUSS');
}

function frontWeaponRange(setup: ReturnType<typeof controllerPlayerCombatant>): number {
  return Math.max(
    0,
    ...setup.weapons.map((component, index) =>
      setup.weaponMounts?.some((mount) => mount.slotIndex === index && mount.facing === 'forward')
        ? (component.weapon?.rangeMeters ?? 0)
        : 0
    )
  );
}

async function planWarningApproach(
  c: ControllerRuntimeContext,
  contact: PatrolContact,
  range: number
): Promise<void> {
  const space = c.state.localSpace!;
  contact.warningPlanning = true;
  const position = space.getSnapshot().instance.ship.position;
  const center = contact.pose.position;
  const direction = { x: position.x - center.x, y: position.y - center.y };
  const point = workPointFromDirection(center, 0, range * 0.65, direction);
  try {
    const plan = await planPointRouteAsync(space.getPointRouteOptions(point));
    if (contacts.get(c) !== contact || contact.departed || contact.stage !== 'warning') return;
    if (!plan.compromised && plan.route.length >= 2)
      space.startNavigation(plan.route[plan.route.length - 1]!, plan.route);
  } catch {
    // Retry through the ordinary route planner on the next approach interval.
  } finally {
    contact.warningPlanning = false;
  }
}

function createWarningRuntime(c: ControllerRuntimeContext, contact: PatrolContact) {
  const space = c.state.localSpace!;
  const defender = npcCombatant(contact.npc);
  const arena = patrolCombatArena(c);
  if (!defender || !arena) return null;
  const condition = contact.systems.snapshot();
  return createStrategicCombatService(
    controllerPlayerCombatant(c.state, c.crew, c.loadouts, c.shipOperations),
    { ...defender, shieldHp: condition.shield.currentHp, hullHp: condition.hull.currentHp },
    space.getSnapshot().instance.seed,
    {
      ...arena,
      defenderPosition: contact.pose.position,
      defenderHeadingRadians: contact.pose.headingRadians,
      defenderVelocity: contact.pose.velocity,
    }
  );
}

function tryWarningApproach(c: ControllerRuntimeContext, contact: PatrolContact, dt: number): void {
  const space = c.state.localSpace!;
  const setup = controllerPlayerCombatant(c.state, c.crew, c.loadouts, c.shipOperations);
  const range = frontWeaponRange(setup);
  if (!range) return;
  contact.warningRetry = Math.max(0, (contact.warningRetry ?? 0) - dt);
  if (contact.warningPlanning) return;
  if (contactDistance(c, contact) <= range * 0.95) {
    if (space.getSnapshot().navigationTarget) space.cancelNavigation();
    const ship = space.getSnapshot().instance.ship;
    const bearing = Math.atan2(
      contact.pose.position.y - ship.position.y,
      contact.pose.position.x - ship.position.x
    );
    const error = turnShipTowardHeading(
      ship,
      bearing,
      setup.turnRateRadiansPerSecond ?? 1,
      dt
    );
    if (Math.abs(error) > 0.08) return;
    const warning = createWarningRuntime(c, contact);
    if (warning?.fireWarningShot?.('attacker')) {
      contact.warning = warning;
      contact.warningFired = true;
      c.systemLog.write('WAFFEN > WARNSCHUSS ABGEGEBEN');
      return;
    }
  }
  if (contact.warningRetry > 0) return;
  contact.warningRetry = 1;
  void planWarningApproach(c, contact, range);
}

function advanceWarning(c: ControllerRuntimeContext, contact: PatrolContact, dt: number): void {
  if (contact.stage !== 'warning') return;
  if (!contact.warningFired) {
    tryWarningApproach(c, contact, dt);
    return;
  }
  const warning = contact.warning;
  if (!warning) return;
  const actor = warning.getParallelActor?.('defender');
  if (actor) {
    actor.position = { ...contact.pose.position };
    actor.headingRadians = contact.pose.headingRadians;
    actor.velocity = { ...contact.pose.velocity };
  }
  warning.advanceWarningShot?.(dt);
  const frame = warning.getSnapshot();
  if (frame.elapsedSeconds < 2 || frame.projectiles.length || frame.beams.length) return;
  contact.systems.syncCombatCondition(frame.defender.shieldHp, frame.defender.hullHp);
  contact.npc.hullHp = frame.defender.hullHp;
  contact.warning = null;
  if (frame.defender.hullHp <= 0) {
    contact.result = 'KONTROLLZIEL DURCH WARNSCHUSS ZERSTÖRT';
    c.economy.patrol.recordInspection(contact.npc.id, 0);
    contact.departed = true;
    return;
  }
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
  contact.systems.advance(dt);
  const collisions = resolveLocalWreckContacts(
    contact.pose,
    contact.pose.velocity,
    instance.asteroids,
    contact.salvage ? salvageFieldPhysicsBodies(contact.salvage) : [],
    shipShieldGeometry(contact.definition),
    contact.definition.nominalLengthMeters,
    () => {
      if (contact.salvage) syncSalvagePhysicsContacts(contact.salvage);
    },
    undefined,
    contact.systems.snapshot().shield.currentHp > 0
  );
  for (const impact of collisions) contact.systems.applyCollision(impact);
  fieldShipContactResolver(
    instance,
    'player',
    (impact) => space.applyExternalCollision(impact),
    (id, impact) => {
      if (id === contact.npc.id) contact.systems.applyCollision(impact);
    }
  )?.();
  contact.npc.hullHp = contact.systems.snapshot().hull.currentHp;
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
  if (!space.getSnapshot().scanAvailable) {
    cancelPatrolLocalScan(c);
    return;
  }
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
            shieldImpacts: contact.systems.snapshot().shieldImpacts,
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
