import type { SectorNpcState } from '../core/npc-types';
import type { WorldPoint } from '../core/world-types';
import { FIELD_EXIT_RADIUS, seededLocalGate } from '../core/local-space-exit';
import { shipFlightBounds } from '../core/ship-flight-physics';
import { boundedSimulationStep, LOCAL_PHYSICS_STEP_SECONDS } from '../core/simulation-step';
import { shipShieldFootprint } from '../core/ship-contact-geometry';
import { generateMiningSpace } from '../systems/local-space';
import { planPointRoute } from '../systems/local-space/local-space-navigation';
import { workSurfaceDistance, workPointFromDirection } from '../systems/local-space/local-space-work-geometry';
import { createLocalNpcPhysicalPose, localNpcFlightPerformance } from '../systems/npcs/npc-local-physical-pose';
import { moveFieldShip } from '../systems/navigation/field-ship-routing';
import { shipTrafficObstacle } from '../systems/navigation/field-traffic-obstacles';
import { getShipDefinition, resolveShipRuntimeSetup } from '../systems/ships';
import { scanPlayerPatrolCargo, settlePlayerPatrolCargo } from '../systems/economy/npc-smuggling-inspection';
import { economyResourceById, isIllegalResource } from '../data/economy/economy-resources';
import { createLocalSpaceViewModel, type LocalSpaceViewModel } from '../features/local-space/local-space-view-model';
import { createMiningLocalSpace } from './game-controller-mining';
import type { ControllerRuntimeContext } from './game-controller-runtime-types';

interface PatrolContact {
  readonly npc: SectorNpcState;
  readonly definition: NonNullable<ReturnType<typeof getShipDefinition>>;
  readonly pose: ReturnType<typeof createLocalNpcPhysicalPose>;
  readonly gate: WorldPoint;
  readonly performance: ReturnType<typeof localNpcFlightPerformance>;
  readonly range: number;
  readonly radius: number;
  readonly skill: number;
  scanning: boolean;
  departed: boolean;
  result: string | null;
  routeDelay: number;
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

/** The normal local field, with no rocks, uses the same entry/exit gate and ship setup. */
export function preparePatrolLocal(c: ControllerRuntimeContext, npc: SectorNpcState): boolean {
  const definition = getShipDefinition(npc.shipId);
  if (!definition || contacts.has(c)) return false;
  const ship = c.state.activeShip;
  const runtime = { ...c.crew.runtimeOptions(ship), installed: c.loadouts.get(ship) };
  const setup = resolveShipRuntimeSetup(ship, runtime);
  const seed = (Date.now() + ++c.state.visitCounter * 2654435761) >>> 0;
  const instance = generateMiningSpace('patrol-inspection:' + npc.id, seed, undefined, 'empty');
  const gate = seededLocalGate(instance.width, instance.height, seed);
  const spawn = { x: instance.width - gate.x, y: instance.height - gate.y };
  const heading = Math.atan2(gate.y - spawn.y, gate.x - spawn.x);
  const performance = localNpcFlightPerformance(npc, 100);
  const pose = createLocalNpcPhysicalPose(spawn, heading, performance.combatSpeed);
  const radius = shipShieldFootprint(definition, spawn, heading).radius;
  const playerRadius = shipShieldFootprint(ship, gate, heading).radius;
  const contact: PatrolContact = {
    npc, definition, pose, gate, performance, radius,
    range: workSurfaceDistance(radius, Math.max(120, playerRadius + 40)),
    skill: setup.sensorCrewSkill,
    scanning: false, departed: false, result: null, routeDelay: 0,
  };
  contacts.set(c, contact);
  c.state.localSpaceSeed = seed;
  c.state.localSpace = createMiningLocalSpace(
    ship, seed, c.economy.mining, { id: instance.sourceLocationId }, runtime,
    c.shipOperations.snapshot(ship, setup.hullMaxHp).hullHp,
    (message) => c.systemLog.write(message),
    undefined, undefined, instance,
    { getTrafficObstacles: () => contact.departed ? [] : [shipTrafficObstacle(npc.id, definition, pose)] }
  );
  c.state.localNpcMining = null;
  c.state.selectedNpcId = npc.id;
  c.navigation.stopPursuit();
  return true;
}

function inRange(c: ControllerRuntimeContext, contact: PatrolContact): boolean {
  const position = c.state.localSpace?.getSnapshot().instance.ship.position;
  return Boolean(position && !contact.departed &&
    Math.hypot(position.x - contact.pose.position.x, position.y - contact.pose.position.y) <= contact.range);
}

export function startPatrolLocalScan(c: ControllerRuntimeContext): void {
  const contact = contacts.get(c);
  const space = c.state.localSpace;
  if (!contact || !space || contact.result || contact.scanning ||
      c.state.selectedNpcId !== contact.npc.id || !space.getSnapshot().scanAvailable ||
      !inRange(c, contact) || !c.economy.patrol.canInspect(contact.npc.id)) return;
  space.scanClock.resetShort();
  contact.scanning = true;
  contact.routeDelay = 0;
}

export function cancelPatrolLocalScan(c: ControllerRuntimeContext): void {
  const contact = contacts.get(c);
  if (!contact) return;
  contact.scanning = false;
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
  const illegal = evidence.map((entry) => 'VERBOTEN · ' +
    (economyResourceById(entry.id)?.name ?? entry.id) + ': ' + entry.qty + ' t');
  const result = settlePlayerPatrolCargo(npc, evidence, (id, amount) => {
    const pool = c.economy.simulation.pools[id];
    if (pool) pool.recordedLosses += amount;
  });
  const reward = c.economy.patrol.recordInspection(npc.id, result.finePaid);
  const detail = result.outcome === 'clear' ? 'KEIN BEFUND' :
    result.confiscated + ' t BESCHLAGNAHMT · GELDSTRAFE ' + result.finePaid + ' CR';
  return detail + ' · PRÄMIE ' + reward + ' CR · ' + ([...legal, ...illegal].join(' / ') || 'KEINE FRACHT');
}

/** Keep using the normal point-route planner and autopilot while a scan tracks a moving contact. */
function followContact(c: ControllerRuntimeContext, contact: PatrolContact, dt: number): void {
  const space = c.state.localSpace;
  if (!space) return;
  contact.routeDelay -= dt;
  if (contact.routeDelay > 0) return;
  contact.routeDelay = 0.6;
  const player = space.getSnapshot().instance.ship.position;
  const pose = contact.pose;
  const center = { x: pose.position.x + pose.velocity.x * 0.6, y: pose.position.y + pose.velocity.y * 0.6 };
  const side = { x: -Math.sin(pose.headingRadians), y: Math.cos(pose.headingRadians) };
  const sign = (player.x - pose.position.x) * side.x + (player.y - pose.position.y) * side.y >= 0 ? 1 : -1;
  const point = workPointFromDirection(center, 0, contact.range - 20, { x: side.x * sign, y: side.y * sign });
  const plan = planPointRoute(space.getPointRouteOptions(point));
  if (plan.route.length >= 2 && !plan.compromised)
    space.startNavigation(plan.route[plan.route.length - 1]!, plan.route);
}

export function tickPatrolLocal(c: ControllerRuntimeContext, seconds: number): void {
  const contact = contacts.get(c);
  const space = c.state.localSpace;
  if (!contact || !space || contact.departed) return;
  const dt = boundedSimulationStep(seconds, LOCAL_PHYSICS_STEP_SECONDS);
  const { instance } = space.getSnapshot();
  const arrived = moveFieldShip(
    contact.pose, contact.gate, contact.performance.combatSpeed, dt,
    [shipTrafficObstacle('player', c.state.activeShip, instance.ship)], contact.radius,
    contact.performance, shipFlightBounds(instance.width, instance.height), { radius: FIELD_EXIT_RADIUS }
  );
  if (arrived || contact.npc.hullHp <= 0 || contact.npc.retiredUntilDay !== undefined) {
    contact.departed = true;
    cancelPatrolLocalScan(c);
    if (!contact.result) {
      c.economy.patrol.cancelInspection();
      c.systemLog.write('PATROUILLE > KONTROLLZIEL ENTWISCHT');
    }
    return;
  }
  if (!contact.scanning) return;
  followContact(c, contact, dt);
  if (!space.scanClock.advanceShortTime(dt, inRange(c, contact))) return;
  contact.result = settle(c, contact);
  cancelPatrolLocalScan(c);
  c.systemLog.write('PATROUILLE > ' + contact.npc.name + ' · ' + contact.result);
}

export function patrolLocalModel(c: ControllerRuntimeContext): LocalSpaceViewModel | null {
  const contact = contacts.get(c);
  const space = c.state.localSpace;
  if (!contact || !space) return null;
  const { npc, definition, pose } = contact;
  const model = createLocalSpaceViewModel(
    space.getSnapshot(), c.state.activeShip, 'FREIRAUM // SCHIFFSKONTROLLE',
    contact.departed ? [] : [{
      id: npc.id, name: npc.name, position: pose.position, headingRadians: pose.headingRadians,
      speed: pose.speed, turnRateRadiansPerSecond: pose.turnRateRadiansPerSecond,
      angularThrust: pose.angularThrust, lateralThrust: pose.lateralThrust,
      longitudinalThrust: pose.longitudinalThrust, phase: 'exiting', targetAsteroidId: null,
      laserActive: false, nominalLengthMeters: definition.nominalLengthMeters,
      spriteUrl: definition.sprite.assetUrl, spriteAspectRatio: definition.sprite.widthPx / definition.sprite.heightPx,
      hardpoints: definition.sprite.hardpoints,
    }], c.state.selectedNpcId
  );
  return {
    ...model,
    miningAvailable: false,
    shortRangeScanProgress: space.scanClock.shortProgress(contact.scanning),
    ...(contact.scanning && { scanContact: { position: pose.position, radius: contact.radius } }),
    contactInspection: {
      targetId: npc.id, inRange: inRange(c, contact), active: contact.scanning,
      result: contact.result, departed: contact.departed,
    },
  };
}
