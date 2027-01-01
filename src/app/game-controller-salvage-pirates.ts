import {
  combatProfileThreat,
  ignoredByPirateRaids,
  type RaidTarget,
} from '../systems/npcs/npc-raid-risk';
import { createPlayerCombatant } from './game-controller-combat';
import type { SalvageSceneOptions } from './game-controller-salvage-types';
import { npcDepotVisitor } from '../core/logistics-depot';
import { pirateHuntAllowedAt } from '../systems/npcs/npc-pirate-classes';
import { narrowsSector } from '../data/maps/narrows-sector';
import type { LocalShieldShipBody } from '../systems/local-space/ship-shield-collision';
import { getShipDefinition } from '../systems/ships';
import { fieldTrafficProvider } from '../systems/navigation/field-traffic-obstacles';
import { syncSalvagePhysicsContacts } from '../systems/salvage/salvage-container-motion';
import { localArmedTraffic } from '../systems/npcs/npc-combat-ai';
import type { SectorNpcState } from '../core/npc-types';
import type { SalvageField } from '../core/salvage-types';
import type { WorldPoint, WorldLocation } from '../core/world-types';
import type { StrategicCombatSnapshot } from '../systems/combat/strategic-combat-service';
import type { LocalPirateTraffic } from '../systems/npcs/npc-local-pirate-service';
import type { NpcLocalSalvageService } from '../systems/npcs/npc-local-salvage-service';
import type { AsteroidSecurityDrone } from '../systems/operations/asteroid-security-drone';
import {
  salvageDroneObstacleAsteroids,
  salvageDroneShipObstacles,
  tickSalvageSecurityDrone,
} from './game-controller-salvage-drone';

export interface SalvagePirateResponseOptions {
  readonly field: SalvageField;
  readonly location?: WorldLocation | undefined;
  readonly allowOutOfRegionPirates?: boolean;
  readonly drone: AsteroidSecurityDrone;
  readonly pirates: LocalPirateTraffic;
  readonly sectorNpcs: readonly SectorNpcState[];
  readonly salvagers: NpcLocalSalvageService['ships'];
  readonly playerPosition: WorldPoint | null;
  readonly playerRadius: number;
  readonly playerThreat?: RaidTarget;
  readonly playerBody?: LocalShieldShipBody;
  readonly onFreighterExit?: (npc: SectorNpcState) => void;
  readonly dt: number;
  readonly playerCombat: StrategicCombatSnapshot | null;
  readonly npcCombats?: readonly StrategicCombatSnapshot[];
  readonly onPirateAttack?: (
    pirateId: string,
    targetId: string,
    piratePosition: WorldPoint,
    targetPosition: WorldPoint
  ) => boolean;
  readonly onDroneAttack?: (pirateId: string, piratePosition: WorldPoint) => boolean;
}

function mirrorSalvageDuels(options: SalvagePirateResponseOptions): Set<string> {
  const { field, drone, pirates, salvagers, sectorNpcs } = options;
  const combatants = new Set<string>();
  for (const duel of [
    ...(options.npcCombats ?? []),
    ...(options.playerCombat ? [options.playerCombat] : []),
  ]) {
    for (const ship of [duel.attacker, duel.defender]) {
      const npc = sectorNpcs.find((entry) => entry.id === ship.id);
      if (npc?.locationId !== field.sourceLocationId) continue;
      if (ship.hullHp <= 0) continue;
      combatants.add(npc.id);
      pirates.syncCombatPose(npc.id, ship.position, ship.headingRadians, ship.velocity, ship);
      for (const salvager of salvagers) {
        if (salvager.npcId === npc.id) {
          salvager.position = { ...ship.position };
          salvager.headingRadians = ship.headingRadians;
          salvager.velocity = { ...ship.velocity };
          delete salvager.routeState;
        }
      }
      if (npc.id === 'security-drone:' + field.sourceLocationId) {
        drone.syncCombatPose(
          ship.position,
          ship.headingRadians,
          ship.velocity,
          ship.hullHp > 0,
          ship
        );
      }
    }
  }
  return combatants;
}

function salvageInterceptionObstacles(options: SalvagePirateResponseOptions) {
  const { field, sectorNpcs, salvagers } = options;
  return (
    fieldTrafficProvider(field)?.('security-drone:' + field.sourceLocationId) ??
    salvageDroneShipObstacles(
      [
        ...salvagers.map((ship) => ({ id: ship.npcId, position: ship.position, radius: 35 })),
        ...options.pirates
          .snapshot(sectorNpcs)
          .map((ship) => ({ id: ship.npcId, position: ship.position, radius: 35 })),
      ],
      options.playerPosition,
      options.playerRadius
    )
  );
}

function advanceDronePatrol(
  options: SalvagePirateResponseOptions,
  combatants: ReadonlySet<string>
): void {
  const { drone, field, sectorNpcs } = options;
  const defender = sectorNpcs.find((npc) => npc.id === 'security-drone:' + field.sourceLocationId);
  const busy = Boolean(defender?.combatMovement || combatants.has(defender?.id ?? ''));
  if (busy) return;
  drone.syncAvailability(defender);
  // Actual attacks are witnessed by the shared fleet coordinator.
  tickSalvageSecurityDrone(drone, field, options.dt, salvageInterceptionObstacles(options));
}

function resolveSalvageTrafficContacts(
  options: SalvagePirateResponseOptions,
  traffic: readonly SectorNpcState[],
  combatants: ReadonlySet<string>,
  rocks: ReturnType<typeof salvageDroneObstacleAsteroids>
): void {
  const bodies: LocalShieldShipBody[] = options.playerBody ? [options.playerBody] : [];
  for (const salvager of options.salvagers) {
    if (combatants.has(salvager.npcId)) continue;
    const ship = getShipDefinition(salvager.shipId);
    if (ship) bodies.push({ id: salvager.npcId, ship, state: salvager });
  }
  // The drone pair phase runs on the authoritative live field registry.
  const hits = options.pirates.resolveShipContacts(traffic, bodies, rocks);
  for (const hit of hits) {
    for (const salvager of options.salvagers) {
      if (salvager.npcId === hit.firstId || salvager.npcId === hit.secondId)
        delete salvager.routeState;
    }
  }
  syncSalvagePhysicsContacts(options.field);
}

function advancePirateTraffic(
  options: SalvagePirateResponseOptions,
  livePirates: readonly SectorNpcState[],
  combatants: ReadonlySet<string>
): void {
  const { pirates, salvagers } = options;
  const rocks = salvageDroneObstacleAsteroids(options.field);
  pirates.tick(
    options.dt,
    livePirates,
    options.playerCombat ? null : options.playerPosition,
    salvagers.map((ship) => ({
      npcId: ship.npcId,
      position: ship.position,
      inCombat:
        combatants.has(ship.npcId) ||
        options.sectorNpcs.some(
          (npc) =>
            npc.id === ship.npcId &&
            (npc.hullHp <= 0 ||
              Boolean(npc.travel) ||
              Boolean(npc.combatMovement) ||
              (npc.combatRecoverySeconds ?? 0) > 0)
        ),
    })),
    rocks,
    (pirateId, targetId, position) => {
      if (combatants.has(targetId) || (targetId === 'player' && options.playerCombat)) return false;
      const targetPosition =
        targetId === 'player'
          ? options.playerPosition
          : (salvagers.find((ship) => ship.npcId === targetId)?.position ??
            pirates.snapshot(livePirates).find((ship) => ship.npcId === targetId)?.position);
      return targetPosition
        ? (options.onPirateAttack?.(pirateId, targetId, position, targetPosition) ?? false)
        : false;
    },
    options.playerCombat?.defender.id,
    options.onFreighterExit,
    fieldTrafficProvider(options.field),
    options.sectorNpcs,
    options.playerThreat
  );
  resolveSalvageTrafficContacts(options, livePirates, combatants, rocks);
}

/** Combat owns fighting ship poses; regular traffic owns everyone else. */
export function advanceSalvagePirateResponse(options: SalvagePirateResponseOptions): void {
  const location =
    options.location ??
    narrowsSector.locations.find((entry) => entry.id === options.field.sourceLocationId);
  const livePirates = options.sectorNpcs.filter(
    (npc) =>
      localArmedTraffic(npc) &&
      !npcDepotVisitor(npc) &&
      npc.locationId === options.field.sourceLocationId &&
      npc.hullHp > 0 &&
      (options.allowOutOfRegionPirates || !location || pirateHuntAllowedAt(npc, location))
  );
  options.pirates.reconcile(livePirates, undefined, fieldTrafficProvider(options.field));
  const combatants = mirrorSalvageDuels(options);
  advanceDronePatrol(options, combatants);
  advancePirateTraffic(options, livePirates, combatants);
}

export function salvagePlayerThreat(options: SalvageSceneOptions): RaidTarget {
  return {
    ignored: ignoredByPirateRaids(options.ship),
    strength: combatProfileThreat({
      ...createPlayerCombatant(options.ship, options.runtimeOptions ?? {}),
      ...(options.currentHullHp !== undefined && { hullHp: options.currentHullHp }),
    }),
    cargoValue: Object.values(options.player.cargo).reduce(
      (sum, lot) => sum + Math.max(0, lot.totalCost),
      0
    ),
  };
}
