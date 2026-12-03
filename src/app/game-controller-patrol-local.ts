import type { StrategicCombatSnapshot } from '../systems/combat/strategic-combat-types';
import {
  advanceSalvageContainerDrift,
  salvageFieldPhysicsBodies,
  syncSalvagePhysicsContacts,
} from '../systems/salvage/salvage-container-motion';
import { FIELD_EXIT_RADIUS } from '../core/local-space-exit';
import { shipFlightBounds } from '../core/ship-flight-physics';
import { boundedSimulationStep, LOCAL_PHYSICS_STEP_SECONDS } from '../core/simulation-step';
import { shipShieldGeometry } from '../core/ship-contact-geometry';
import { applyFieldShipContacts } from '../systems/local-space/local-space-wreck-contacts';
import { startFieldApproach } from './game-controller-field-approach';
import { advancePositionKeeping } from '../systems/local-space/local-space-station-keeping';
import { endTrafficLeg } from '../systems/navigation/field-traffic-priority';
import { fieldTrafficObstacles } from '../systems/navigation/field-traffic-obstacles';
import { solidFieldRockObstacles } from '../systems/local-space/local-asteroid-footprint';
import { fieldShipContactResolver } from './game-controller-field-traffic';
import {
  syncMiningCombatField,
  syncSalvageCombatField,
} from '../systems/combat/field-combat-arena';
import { advanceWarning, beginPatrolWarning, warningArena } from './game-controller-patrol-warning';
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
  contact.scanRetry = 0;
  space.cancelNavigation();
  if (inRange(c, contact)) {
    beginScanMeasurement(c, contact);
    return;
  }
  await planScanApproach(c, contact);
}

function beginScanMeasurement(c: ControllerRuntimeContext, contact: PatrolContact): void {
  c.state.localSpace?.cancelNavigation();
  contact.scanApproach = false;
  contact.scanning = true;
}

async function planScanApproach(
  c: ControllerRuntimeContext,
  contact: PatrolContact
): Promise<void> {
  const space = c.state.localSpace;
  if (!space || contact.scanPlanning) return;
  contact.scanPlanning = true;
  contact.scanRetry = 1;
  try {
    await startFieldApproach(
      space,
      contact.pose.position,
      contact.range - 32,
      () =>
        contacts.get(c) === contact &&
        c.state.localSpace === space &&
        contact.scanApproach &&
        contact.stage === 'stopped' &&
        !contact.departed
    );
  } catch {
    // Keep the accepted scan order; retry against the live target position.
  } finally {
    contact.scanPlanning = false;
  }
}

function advanceScanApproach(c: ControllerRuntimeContext, contact: PatrolContact, dt: number): void {
  if (!contact.scanApproach) return;
  if (inRange(c, contact)) {
    beginScanMeasurement(c, contact);
    return;
  }
  contact.scanRetry = Math.max(0, (contact.scanRetry ?? 0) - dt);
  if (
    !contact.scanPlanning &&
    !c.state.localSpace?.getSnapshot().navigationTarget &&
    !contact.scanRetry
  )
    void planScanApproach(c, contact);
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
  if (contact?.stage !== 'approaching' || contact.stopPlanning) return;
  contact.stage = 'stop-approach';
  contact.stopRetry = 0;
  c.systemLog.write('NAV > ABFANGKURS FÜR ANHALTEBEFEHL');
  advanceStopApproach(c, contact, 0);
}

async function planStopApproach(
  c: ControllerRuntimeContext,
  contact: PatrolContact
): Promise<void> {
  const space = c.state.localSpace;
  if (!space) return;
  contact.stopPlanning = true;
  try {
    await startFieldApproach(
      space,
      contact.pose.position,
      contact.stopRange * 0.6,
      () =>
        contacts.get(c) === contact &&
        c.state.localSpace === space &&
        contact.stage === 'stop-approach' &&
        !contact.departed
    );
  } catch {
    // The next simulation interval retries with the current target position.
  } finally {
    contact.stopPlanning = false;
  }
}

function advanceStopApproach(c: ControllerRuntimeContext, contact: PatrolContact, dt: number): void {
  if (contact.stage !== 'stop-approach') return;
  const space = c.state.localSpace;
  if (!space) return;
  if (contactDistance(c, contact) <= contact.stopRange) {
    space.cancelNavigation();
    requestStop(c, contact, false);
    return;
  }
  contact.stopRetry = Math.max(0, (contact.stopRetry ?? 0) - dt);
  if (contact.stopPlanning || contact.stopRetry > 0) return;
  contact.stopRetry = 2;
  void planStopApproach(c, contact);
}

export function cancelPatrolApproach(c: ControllerRuntimeContext): void {
  const contact = contacts.get(c);
  if (contact?.stage === 'stop-approach') {
    contact.stage = 'approaching';
    c.state.localSpace?.cancelNavigation();
  }
  if (contact?.stage === 'warning' && !contact.warningFired) {
    contact.stage = 'refused';
    c.state.localSpace?.cancelNavigation();
  }
  cancelPatrolLocalScan(c);
}

export function patrolCombatTarget(c: ControllerRuntimeContext, id: string) {
  const contact = selectedContact(c);
  return contact?.npc.id === id && contact.stage === 'resisting' ? contact.pose : null;
}

/** The same field bodies are handed to the native combat engine. */
export function patrolCombatArena(c: ControllerRuntimeContext) {
  const contact = contacts.get(c);
  return contact ? warningArena(c, contact) : null;
}

export function firePatrolWarning(c: ControllerRuntimeContext): void {
  const contact = selectedContact(c);
  if (contact) beginPatrolWarning(c, contact);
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

function retirePatrolContact(c: ControllerRuntimeContext, contact: PatrolContact): void {
  contact.departed = true;
  if (contact.stage === 'stop-approach' || contact.stage === 'warning')
    c.state.localSpace?.cancelNavigation();
  cancelPatrolLocalScan(c);
  if (!contact.result) {
    c.economy.patrol.cancelInspection();
    c.systemLog.write('PATROUILLE > KONTROLLZIEL ENTWISCHT');
  }
}

export function tickPatrolLocal(c: ControllerRuntimeContext, seconds: number): void {
  const contact = contacts.get(c);
  const space = c.state.localSpace;
  if (!contact || !space || contact.stage === 'combat') return;
  const dt = boundedSimulationStep(seconds, LOCAL_PHYSICS_STEP_SECONDS);
  if (contact.salvage) advanceSalvageContainerDrift(contact.salvage, dt);
  if (contact.departed) return;
  contact.radioSeconds = Math.max(0, contact.radioSeconds - dt);
  if (contact.warningCooldowns)
    contact.warningCooldowns = contact.warningCooldowns.map((value) => Math.max(0, value - dt));
  const arrived = advanceContact(c, contact, dt);
  const instance = space.getSnapshot().instance;
  contact.systems.advance(dt);
  applyFieldShipContacts(
    contact.systems,
    contact.pose,
    contact.pose.velocity,
    instance.asteroids,
    contact.salvage ? salvageFieldPhysicsBodies(contact.salvage) : [],
    shipShieldGeometry(contact.definition),
    contact.definition.nominalLengthMeters,
    () => {
      if (contact.salvage) syncSalvagePhysicsContacts(contact.salvage);
    },
    undefined
  );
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
    retirePatrolContact(c, contact);
    return;
  }
  advanceStopApproach(c, contact, dt);
  advanceWarning(c, contact, dt, () => requestStop(c, contact, true));
  advancePatrolScan(c, contact, dt);
}

function advancePatrolScan(c: ControllerRuntimeContext, contact: PatrolContact, dt: number): void {
  if (!contact.scanApproach && !contact.scanning) return;
  const space = c.state.localSpace!;
  if (contact.stage !== 'stopped' || !space.getSnapshot().scanAvailable) {
    cancelPatrolLocalScan(c);
    return;
  }
  advanceScanApproach(c, contact, dt);
  if (!contact.scanning) return;
  if (!inRange(c, contact)) {
    space.scanClock.resetShort();
    contact.scanning = false;
    contact.scanApproach = true;
    contact.scanRetry = 0;
    advanceScanApproach(c, contact, dt);
    return;
  }
  if (!space.scanClock.advanceShortTime(dt, true)) return;
  contact.result = settle(c, contact);
  contact.stage = 'released';
  contact.hold = null;
  cancelPatrolLocalScan(c);
  c.systemLog.write('PATROUILLE > ' + contact.npc.name + ' · ' + contact.result);
}

export function markPatrolCombatStarted(c: ControllerRuntimeContext, id: string): void {
  const contact = contacts.get(c);
  if (contact?.npc.id !== id) return;
  contact.stage = 'combat';
  const combat = c.engagements.activePlayerCombat();
  const frame = combat?.getSnapshot();
  if (!frame) return;
  const side = frame.defender.id === id ? 'defender' : 'attacker';
  const first = combat?.getParallelActor?.(side);
  const second = combat?.getParallelActor?.(side === 'attacker' ? 'defender' : 'attacker');
  const actor = first?.setup.id === id ? first : second;
  const player = first?.setup.id === id ? second : first;
  if (player && contact.warningCooldowns) {
    player.cooldowns.forEach((value, index) => {
      player.cooldowns[index] = contact.warningCooldowns?.[index] ?? value;
    });
  }
  if (actor?.setup.id !== id) return;
  const condition = contact.systems.snapshot();
  actor.shieldHp = Math.min(actor.shieldMaxHp, condition.shield.currentHp);
  actor.hullHp = Math.min(actor.hullMaxHp, condition.hull.currentHp);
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
