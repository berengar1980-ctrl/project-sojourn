import type { SectorNpcState } from '../core/npc-types';
import type { WorldPoint } from '../core/world-types';
import type { SalvageField } from '../core/salvage-types';
import { createDuelField, DUEL_MAPS } from '../systems/combat/duel-arena-presets';
import {
  salvageFieldPhysicsBodies,
  syncSalvagePhysicsContacts,
} from '../systems/salvage/salvage-container-motion';
import { seededLocalGate } from '../core/local-space-exit';
import { shipShieldFootprint } from '../core/ship-contact-geometry';
import { generateMiningSpace } from '../systems/local-space';
import { workSurfaceDistance } from '../systems/local-space/local-space-work-geometry';
import { registerTrafficPose } from '../systems/navigation/field-traffic-priority';
import { fieldTrafficObstacles } from '../systems/navigation/field-traffic-obstacles';
import { bindLiveFieldShips } from './game-controller-field-traffic';
import { clearCombatSpawn } from '../systems/combat/combat-field-spawns';
import {
  createLocalSpaceShipSystems,
  type LocalSpaceShipSystems,
} from '../systems/local-space/local-space-ship-systems';
import { npcCombatant } from '../systems/combat/npc-combatant-setup';
import type { StrategicCombatService } from '../systems/combat/strategic-combat-service';
import {
  createLocalNpcPhysicalPose,
  localNpcFlightPerformance,
} from '../systems/npcs/npc-local-physical-pose';
import type { FieldRouteShip } from '../systems/navigation/field-ship-routing';
import { getShipDefinition, resolveShipRuntimeSetup } from '../systems/ships';
import { createMiningLocalSpace } from './game-controller-mining';
import type { ControllerRuntimeContext } from './game-controller-runtime-types';

export interface PatrolContact {
  readonly npc: SectorNpcState;
  readonly systems: LocalSpaceShipSystems;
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
  scanRetry?: number;
  stopPlanning?: boolean;
  stopRetry?: number;
  radioSeconds: number;
  radioMessage: string;
  readonly stopRange: number;
  departed: boolean;
  result: string | null;
  stage:
    | 'approaching'
    | 'stop-approach'
    | 'refused'
    | 'warning'
    | 'resisting'
    | 'stopping'
    | 'stopped'
    | 'combat'
    | 'released';
  hold: WorldPoint | null;
  warning: StrategicCombatService | null;
  warningPlanning?: boolean;
  warningFired?: boolean;
  warningRetry?: number;
  warningCooldowns?: number[];
}

export const contacts = new WeakMap<ControllerRuntimeContext, PatrolContact>();

export function patrolLocalActive(c: ControllerRuntimeContext): boolean {
  return contacts.has(c);
}

export function destroyPatrolLocal(c: ControllerRuntimeContext): void {
  if (!contacts.has(c)) return;
  c.economy.patrol.cancelInspection();
  contacts.delete(c);
}

function createPatrolContactSystems(
  npc: SectorNpcState,
  definition: PatrolContact['definition'],
  combatant: NonNullable<ReturnType<typeof npcCombatant>>
): LocalSpaceShipSystems {
  return createLocalSpaceShipSystems(
    {
      shieldMaxHp: combatant.shieldMaxHp ?? combatant.shieldHp,
      shieldModifier: combatant.shieldGeometry?.modifier ?? 1,
      hullMaxHp: combatant.hullMaxHp ?? npc.hullMaxHp,
      hullCurrentHp: npc.hullHp,
      scanAvailable: true,
      sensorModifier: 1,
      sensorCrewSkill: combatant.sensorCrewSkill ?? 0,
      reactorOutput: 0,
      reactorContinuousUsed: 0,
    },
    definition.sprite.hardpoints
  );
}

function patrolEntryPosition(
  arena: ReturnType<typeof createDuelField>['arena'],
  gate: PatrolContact['gate']
): PatrolContact['gate'] {
  // Keep the shared exit clear of the stationary player: the NPC must be
  // able to plan its entire departure leg without waiting for player input.
  const inward = {
    x: gate.x + (arena.width / 2 - gate.x) * 0.35,
    y: gate.y + (arena.height / 2 - gate.y) * 0.35,
  };
  const entry = clearCombatSpawn(arena, inward);
  return Math.hypot(entry.x - gate.x, entry.y - gate.y) >= 300
    ? entry
    : clearCombatSpawn(arena, inward, gate);
}

/** Use the existing PvP field presets with the ordinary local scene and exit. */
export function preparePatrolLocal(c: ControllerRuntimeContext, npc: SectorNpcState): boolean {
  const definition = getShipDefinition(npc.shipId);
  const combatant = npcCombatant(npc);
  if (!definition || !combatant || contacts.has(c)) return false;
  const ship = c.state.activeShip;
  const runtime = { ...c.crew.runtimeOptions(ship), installed: c.loadouts.get(ship) };
  const setup = resolveShipRuntimeSetup(ship, runtime);
  const seed = (Date.now() + ++c.state.visitCounter * 2654435761) >>> 0;
  const locationId = 'patrol-inspection:' + npc.id;
  const field = createDuelField(DUEL_MAPS[seed % DUEL_MAPS.length]!.id, seed, locationId);
  const instance = field.mining ?? generateMiningSpace(locationId, seed, undefined, 'empty');
  const gate = seededLocalGate(instance.width, instance.height, seed);
  const arena = field.arena;
  instance.ship.position = patrolEntryPosition(arena, gate);
  const spawn = clearCombatSpawn(
    arena,
    { x: instance.width - gate.x, y: instance.height - gate.y },
    instance.ship.position
  );
  const heading = Math.atan2(gate.y - spawn.y, gate.x - spawn.x);
  const performance = localNpcFlightPerformance(npc, 100);
  const pose = createLocalNpcPhysicalPose(spawn, heading, performance.combatSpeed);
  const radius = shipShieldFootprint(definition, spawn, heading).radius;
  const playerRadius = shipShieldFootprint(ship, gate, heading).radius;
  const contact: PatrolContact = {
    npc,
    systems: createPatrolContactSystems(npc, definition, combatant),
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
      hullScars: c.shipOperations.snapshot(ship, setup.hullMaxHp).hullScars ?? [],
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
      : [
          {
            id: npc.id,
            ship: definition,
            pose,
            fixed: false,
            shieldActive: contact.systems.snapshot().shield.currentHp > 0,
            bounds: instance,
          },
        ]),
  ]);
  c.state.localNpcMining = null;
  c.state.selectedNpcId = null;
  c.navigation.stopPursuit();
  return true;
}
