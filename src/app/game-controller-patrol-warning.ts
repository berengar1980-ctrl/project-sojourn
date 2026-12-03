import { turnShipTowardHeading } from '../core/ship-flight-physics';
import { planPointRouteAsync } from '../systems/local-space';
import { workPointFromDirection } from '../systems/local-space/local-space-work-geometry';
import { createStrategicCombatService } from '../systems/combat/strategic-combat-service';
import { npcCombatant } from '../systems/combat/npc-combatant-setup';
import {
  miningFieldCombatArena,
  salvageFieldCombatArena,
} from '../systems/combat/field-combat-arena';
import { controllerPlayerCombatant } from './game-controller-ship-service';
import { contacts, type PatrolContact } from './game-controller-patrol-field';
import type { ControllerRuntimeContext } from './game-controller-runtime-types';

export function warningArena(c: ControllerRuntimeContext, contact: PatrolContact) {
  const space = c.state.localSpace;
  if (!space) return null;
  const { instance } = space.getSnapshot();
  return {
    ...miningFieldCombatArena(instance, space.getShipWorldVelocity()),
    ...(contact.salvage && salvageFieldCombatArena(contact.salvage)),
    useFieldBounds: true,
    exitPoint: contact.gate,
  };
}

export function beginPatrolWarning(c: ControllerRuntimeContext, contact: PatrolContact): void {
  if (contact.stage !== 'refused') return;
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
    if (
      contacts.get(c) !== contact ||
      c.state.localSpace !== space ||
      contact.departed ||
      contact.stage !== 'warning'
    )
      return;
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
  const arena = warningArena(c, contact);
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
  const position = space.getSnapshot().instance.ship.position;
  if (
    Math.hypot(position.x - contact.pose.position.x, position.y - contact.pose.position.y) <=
    range * 0.95
  ) {
    if (space.getSnapshot().navigationTarget) space.cancelNavigation();
    const ship = space.getSnapshot().instance.ship;
    const bearing = Math.atan2(
      contact.pose.position.y - ship.position.y,
      contact.pose.position.x - ship.position.x
    );
    const error = turnShipTowardHeading(ship, bearing, setup.turnRateRadiansPerSecond ?? 1, dt);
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

export function advanceWarning(
  c: ControllerRuntimeContext,
  contact: PatrolContact,
  dt: number,
  onComplete: () => void
): void {
  if (contact.stage !== 'warning') return;
  if (!contact.warningFired) {
    tryWarningApproach(c, contact, dt);
    return;
  }
  const warning = contact.warning;
  if (!warning) return;
  const player = warning.getParallelActor?.('attacker');
  const local = c.state.localSpace?.getSnapshot();
  if (player && local) {
    player.position = { ...local.instance.ship.position };
    player.headingRadians = local.instance.ship.headingRadians;
    player.velocity = { ...local.instance.ship.velocity };
  }
  const actor = warning.getParallelActor?.('defender');
  if (actor) {
    actor.position = { ...contact.pose.position };
    actor.headingRadians = contact.pose.headingRadians;
    actor.velocity = { ...contact.pose.velocity };
  }
  warning.advanceWarningShot?.(dt);
  const frame = warning.getSnapshot();
  contact.systems.syncCombatCondition(frame.defender.shieldHp, frame.defender.hullHp);
  contact.npc.hullHp = frame.defender.hullHp;
  if (frame.elapsedSeconds < 2 || frame.projectiles.length || frame.beams.length) return;
  contact.warningCooldowns = player ? [...player.cooldowns] : [];
  contact.warning = null;
  if (frame.defender.hullHp <= 0) {
    contact.result = 'KONTROLLZIEL DURCH WARNSCHUSS ZERSTÖRT';
    c.economy.patrol.recordInspection(contact.npc.id, 0);
    contact.departed = true;
    return;
  }
  onComplete();
}
