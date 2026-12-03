import { startFieldApproach } from './game-controller-field-approach';
import {
  scanPlayerPatrolCargo,
  settlePlayerPatrolCargo,
} from '../systems/economy/npc-smuggling-inspection';
import { economyResourceById, isIllegalResource } from '../data/economy/economy-resources';
import { contacts, type PatrolContact } from './game-controller-patrol-field';
import type { ControllerRuntimeContext } from './game-controller-runtime-types';

export function inRange(c: ControllerRuntimeContext, contact: PatrolContact): boolean {
  const position = c.state.localSpace?.getSnapshot().instance.ship.position;
  return Boolean(
    position &&
    !contact.departed &&
    Math.hypot(position.x - contact.pose.position.x, position.y - contact.pose.position.y) <=
      contact.range
  );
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

function advanceScanApproach(
  c: ControllerRuntimeContext,
  contact: PatrolContact,
  dt: number
): void {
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

export function advancePatrolScan(
  c: ControllerRuntimeContext,
  contact: PatrolContact,
  dt: number
): void {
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
