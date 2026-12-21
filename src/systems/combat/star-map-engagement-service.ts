import { combatProfileThreat, raidOpportunity, raidTargetScore } from '../npcs/npc-raid-risk';
import { startFreightAmbush } from './freight-ambush';
import {
  approachRaid,
  interceptRaid,
  patrolDistress,
  npcChaseReady,
  recoverOrphanedNpcChases,
  updateNpcChases,
  updateNpcChaseCooldowns,
} from './star-map-npc-chases';
import { reactToPlayerAttack } from './player-attack-reaction';
import { createCareerFleetEncounter, createNpcFleetEncounter } from './career-fleet-encounter';
import type {
  StarMapEngagementService,
  StarMapEngagementOptions,
} from './star-map-engagement-contract';
export type {
  StarMapEngagementService,
  StarMapEngagementOptions,
} from './star-map-engagement-contract';
import type { SectorNpcState } from '../../core/npc-types';
import type { ChaseRecord, EngagementRuntime } from './star-map-engagement-runtime-types';

import { canRaidCivilianCargo, pirateMayIntercept } from './pirate-interception-policy';
import { protectedBySafeDestination } from '../navigation/route-safety';

import {
  npcDefenseReaction,
  npcMayInitiateAttack,
  npcMayTargetNpc,
  rivalPirateGroups,
} from '../npcs/npc-combat-ai';

import type { StrategicCombatArenaOptions } from './strategic-combat-service';

import { npcCombatant } from './npc-combatant-setup';
import {
  finishPlayerCombat,
  fieldCombat,
  hasFieldCombat,
  prepareFieldCombatArena,
  resetFieldCombatSteps,
  syncFieldCombatTraffic,
  registerFieldCombatWreck,
  removeFieldCombatWrecks,
  joinBackgroundCombat,
  resolveBackgroundCombats,
  reportFieldFleetLosses,
  reportNpcBoardingResults,
  restorePlayerFleet,
} from './star-map-engagement-fleet-resolution';
import { distance, pairKey } from './npc-engagement-geometry';
import {
  attackExistingPlayerFleetTarget,
  attackPlayerFleetNpc,
  updatePlayerChase,
  updatePiratePlayerChase,
} from './star-map-engagement-player-attack';

const PLAYER_ID = 'player';

const NPC_ATTACK_SCAN_RANGE = 650;

function engagementNpc(runtime: EngagementRuntime, id: string): SectorNpcState | null {
  return runtime.options.sectorNpcs.npcs.find((npc) => npc.id === id) ?? null;
}

function startNpcAttack(
  runtime: EngagementRuntime,
  attacker: SectorNpcState,
  defender: SectorNpcState,
  customs?: ChaseRecord['customs']
): boolean {
  const attackerPosition = runtime.options.sectorNpcs.livePosition(attacker);
  const defenderPosition = runtime.options.sectorNpcs.livePosition(defender);
  if (
    !runtime.options.sectorNpcs.startPursuit(
      attacker,
      'npc',
      defender.id,
      defenderPosition,
      'Abfangverfolgung'
    )
  ) {
    return false;
  }

  if (customs?.resist ?? npcDefenseReaction(defender) === 'fight') {
    runtime.options.sectorNpcs.startPursuit(
      defender,
      'npc',
      attacker.id,
      attackerPosition,
      'Gegenangriff'
    );
  } else {
    runtime.options.sectorNpcs.startFlee(defender, 'npc', attacker.id, attackerPosition, 'Flucht');
  }

  runtime.npcChases.set(attacker.id, {
    attackerId: attacker.id,
    targetId: defender.id,
    initialDistance: distance(attackerPosition, defenderPosition),
    ...(customs && { customs }),
  });
  if (
    attacker.pirate &&
    runtime.options.patrolOnDuty?.() &&
    patrolDistress(runtime).some((r) => r.attackerId === attacker.id)
  ) {
    runtime.options.log(
      'NOTRUF > ' +
        defender.name +
        ' wird von ' +
        attacker.name +
        ' verfolgt · Aufträge → Patrouille → Eingreifen'
    );
    return true;
  }
  runtime.options.log(
    'NPC COMBAT > ' + attacker.name.toUpperCase() + ' VERFOLGT ' + defender.name.toUpperCase()
  );
  return true;
}

function scanForPiratePlayerAttack(runtime: EngagementRuntime): void {
  if (runtime.options.isPlayerInCampaignSystem?.()) return;
  if (runtime.playerCombat || runtime.playerChase || runtime.piratePlayerChase) return;
  const navigation = runtime.options.navigation.getSnapshot();
  if (!navigation.isTravelling || navigation.isPursuing) return;
  const world = runtime.options.world?.();
  if (world && protectedBySafeDestination(world, navigation.currentPosition)) return;
  const player = runtime.options.getPlayerCombatant();
  const playerStrength = combatProfileThreat(player);
  const target = runtime.options.sectorNpcs.npcs
    .filter(
      (npc) =>
        npc.pirate &&
        runtime.options.mayInterceptPlayer?.(npc) !== false &&
        pirateMayIntercept(world, npc, navigation.currentPosition) &&
        runtime.options.mayInitiateAttack?.(npc) !== false &&
        npcMayInitiateAttack(npc) &&
        npcChaseReady(runtime, npc) &&
        raidTargetScore(npc, { strength: playerStrength, cargoValue: 0 }, 0) > 0 &&
        !runtime.options.playerProtectedFromPirate?.(npc)
    )
    .map((npc) => ({
      npc,
      range: distance(runtime.options.sectorNpcs.livePosition(npc), navigation.currentPosition),
    }))
    .filter((entry) => entry.range <= NPC_ATTACK_SCAN_RANGE)
    .sort((first, second) => first.range - second.range)[0];
  if (!target) return;
  if (
    !runtime.options.sectorNpcs.startPursuit(
      target.npc,
      'player',
      PLAYER_ID,
      navigation.currentPosition,
      'Korsaren-Abfangkurs'
    )
  ) {
    return;
  }
  runtime.piratePlayerChase = {
    attackerId: target.npc.id,
    targetId: PLAYER_ID,
    initialDistance: target.range,
  };
  runtime.options.log('COMBAT > KORSAREN-ABFANGKURS · ' + target.npc.name.toUpperCase());
}

function npcAttackTarget(
  runtime: EngagementRuntime,
  attacker: SectorNpcState
): SectorNpcState | null {
  const attackerPosition = runtime.options.sectorNpcs.livePosition(attacker);
  const world = runtime.options.world?.();
  return (
    runtime.options.sectorNpcs.npcs
      .filter((candidate) => {
        if (
          candidate.id === attacker.id ||
          runtime.npcChaseCooldowns.has(candidate.id) ||
          runtime.options.fieldOwnsContact?.(candidate) ||
          runtime.options.protectsNpc?.(attacker, candidate)
        )
          return false;
        if (!npcMayTargetNpc(attacker, candidate)) return false;
        if (!attacker.pirate) return true;
        if (rivalPirateGroups(attacker, candidate)) return true;
        // Career geography and cargo rights remain additional world restrictions.
        return canRaidCivilianCargo(
          world,
          attacker,
          candidate,
          runtime.options.sectorNpcs.livePosition(candidate)
        );
      })
      .map((candidate) => ({
        candidate,
        range: distance(attackerPosition, runtime.options.sectorNpcs.livePosition(candidate)),
        score: attacker.pirate
          ? raidOpportunity(attacker, candidate, runtime.options.sectorNpcs.npcs)
          : 1,
      }))
      .filter((entry) => entry.range <= NPC_ATTACK_SCAN_RANGE && entry.score > 0)
      .sort(
        (first, second) =>
          second.score / Math.max(100, second.range) - first.score / Math.max(100, first.range)
      )[0]?.candidate ?? null
  );
}

function scanForNpcAttacks(runtime: EngagementRuntime): void {
  for (const attacker of runtime.options.sectorNpcs.npcs) {
    if (
      runtime.options.fieldOwnsContact?.(attacker) ||
      runtime.options.mayInitiateAttack?.(attacker) === false ||
      !npcMayInitiateAttack(attacker) ||
      !npcChaseReady(runtime, attacker) ||
      runtime.npcChases.has(attacker.id)
    )
      continue;
    const target = npcAttackTarget(runtime, attacker);
    if (target) startNpcAttack(runtime, attacker, target);
  }
}

function beginPlayerCombat(
  runtime: EngagementRuntime,
  target: SectorNpcState,
  arena?: StrategicCombatArenaOptions,
  playerInitiated = false
): void {
  const playerSetup = runtime.options.getPlayerCombatant();
  const npcSetup = npcCombatant(target);
  if (!npcSetup) return;
  runtime.options.navigation.stopPursuit();
  runtime.options.sectorNpcs.markEngaged(target, 'player', PLAYER_ID, 'Gefecht mit Spieler');
  runtime.playerFleet = createCareerFleetEncounter(
    playerSetup,
    target,
    runtime.options.sectorNpcs.npcs,
    playerInitiated,
    prepareFieldCombatArena(runtime, target.locationId, arena),
    {
      ...(runtime.options.fieldOwnsContact && {
        fieldOwnsContact: runtime.options.fieldOwnsContact,
      }),
      ...(runtime.options.fieldWitness ? { fieldWitness: runtime.options.fieldWitness } : {}),
      positionOf: (npc) => runtime.options.sectorNpcs.livePosition(npc),
      headingOf: (npc) => runtime.options.sectorNpcs.liveHeading(npc),
      playerPosition: runtime.options.navigation.getSnapshot().currentPosition,
    }
  );
  runtime.playerCombat = runtime.playerFleet.combat;
  runtime.playerEnemy = target;
  runtime.playerChase = null;
  runtime.options.log('COMBAT > KONTAKT · KAMPF BEGINNT GEGEN ' + target.name.toUpperCase());
}

function beginBackgroundCombat(
  runtime: EngagementRuntime,
  attacker: SectorNpcState,
  defender: SectorNpcState,
  arena?: StrategicCombatArenaOptions
): void {
  const attackerSetup = npcCombatant(attacker);
  const defenderSetup = npcCombatant(defender);
  if (!attackerSetup || !defenderSetup) return;
  const fleet = createNpcFleetEncounter(
    attacker,
    defender,
    runtime.options.sectorNpcs.npcs,
    prepareFieldCombatArena(runtime, attacker.locationId, arena),
    {
      ...(runtime.options.fieldOwnsContact && {
        fieldOwnsContact: runtime.options.fieldOwnsContact,
      }),
      ...(runtime.options.fieldWitness ? { fieldWitness: runtime.options.fieldWitness } : {}),
      positionOf: (npc) => runtime.options.sectorNpcs.livePosition(npc),
      headingOf: (npc) => runtime.options.sectorNpcs.liveHeading(npc),
    }
  );
  const key = pairKey(attacker.id, defender.id);
  runtime.options.sectorNpcs.markEngaged(attacker, 'npc', defender.id, 'Gefecht');
  runtime.options.sectorNpcs.markEngaged(defender, 'npc', attacker.id, 'Gefecht');
  runtime.backgroundCombats.set(key, {
    first: attacker,
    second: defender,
    combat: fleet.combat,
    fleet,
    ...(runtime.npcChases.get(attacker.id)?.customs && {
      customs: runtime.npcChases.get(attacker.id)!.customs!,
    }),
  });
  runtime.options.onNpcFleetStarted?.();
  runtime.npcChases.delete(attacker.id);
  runtime.options.log(
    'NPC COMBAT > KONTAKT · ' + attacker.name.toUpperCase() + ' VS ' + defender.name.toUpperCase()
  );
}

function engageNpc(
  runtime: EngagementRuntime,
  npcId: string,
  arena?: StrategicCombatArenaOptions,
  playerInitiated = true
): boolean {
  const target = engagementNpc(runtime, npcId);
  if (!target || target.hullHp <= 0) return false;
  if (runtime.playerCombat)
    return Boolean(playerInitiated && arena && attackPlayerFleetNpc(runtime, target, arena));
  if (runtime.options.isPlayerInCampaignSystem?.()) return false;
  if (target.combatMovement?.mode === 'engaged')
    return Boolean(playerInitiated && arena && joinBackgroundCombat(runtime, target, arena));
  if (playerInitiated) runtime.options.onPlayerAttack?.(target);
  beginPlayerCombat(runtime, target, arena, playerInitiated);
  return runtime.playerCombat !== null;
}

function attackNpc(runtime: EngagementRuntime, npcId: string): boolean {
  if (runtime.playerCombat) return false;
  const target = engagementNpc(runtime, npcId);
  if (!target || target.hullHp <= 0 || target.combatMovement) return false;
  const playerPosition = runtime.options.navigation.getSnapshot().currentPosition;
  const targetPosition = runtime.options.sectorNpcs.livePosition(target);
  runtime.options.onPlayerAttack?.(target);
  runtime.options.navigation.startPursuit(target.id, targetPosition);
  runtime.playerChase = {
    attackerId: PLAYER_ID,
    targetId: target.id,
    initialDistance: distance(playerPosition, targetPosition),
  };
  reactToPlayerAttack(runtime.options, target, PLAYER_ID);
  runtime.options.log('COMBAT > VERFOLGUNG ' + target.name.toUpperCase());
  return true;
}

function syncPlayerPursuitTarget(runtime: EngagementRuntime): void {
  const targetId = runtime.options.navigation.getSnapshot().pursuitTargetId;
  if (!targetId) return;
  const target = engagementNpc(runtime, targetId);
  if (target) {
    runtime.options.navigation.updatePursuitTarget(runtime.options.sectorNpcs.livePosition(target));
  }
}

function tickEngagements(runtime: EngagementRuntime, deltaSeconds: number): void {
  runtime.finishedFieldDuels.length = 0;
  resetFieldCombatSteps(runtime);
  updateNpcChaseCooldowns(runtime, deltaSeconds);
  recoverOrphanedNpcChases(runtime);
  if (runtime.options.isPlayerInCampaignSystem?.()) {
    updateNpcChases(runtime, beginBackgroundCombat, deltaSeconds);
    resolveBackgroundCombats(runtime, deltaSeconds);
    return;
  }
  runtime.attackScanAccumulator += Math.max(0, deltaSeconds);
  if (runtime.attackScanAccumulator >= 1) {
    runtime.attackScanAccumulator = 0;
    scanForPiratePlayerAttack(runtime);
    scanForNpcAttacks(runtime);
  }
  updatePiratePlayerChase(runtime, deltaSeconds, beginPlayerCombat);
  updatePlayerChase(runtime, beginPlayerCombat);
  const intercepted = approachRaid(runtime);
  if (intercepted) engageNpc(runtime, intercepted.id);
  updateNpcChases(runtime, beginBackgroundCombat, deltaSeconds);
  resolveBackgroundCombats(runtime, deltaSeconds);
  if (runtime.playerFleet) {
    runtime.playerFleet.joinNearby(
      runtime.options.navigation.getSnapshot().currentPosition,
      runtime.options.sectorNpcs.npcs,
      (npc) => runtime.options.sectorNpcs.livePosition(npc),
      (npc) => runtime.options.sectorNpcs.markEngaged(npc, 'player', PLAYER_ID, 'Flottengefecht')
    );
    runtime.playerFleet.tick(deltaSeconds);
    reportNpcBoardingResults(runtime, runtime.playerFleet);
    reportFieldFleetLosses(runtime, runtime.playerFleet);
  }
}

function customsEngagementActions(
  runtime: EngagementRuntime
): Pick<
  StarMapEngagementService,
  'customsPlayerPursuitActive' | 'pursueCustomsPlayer' | 'pursueCustomsNpc'
> {
  const options = runtime.options;
  return {
    customsPlayerPursuitActive: () => Boolean(runtime.piratePlayerChase?.playerCustoms),
    pursueCustomsPlayer: (patrolId, onFinished) => {
      const patrol = engagementNpc(runtime, patrolId);
      if (
        !patrol ||
        patrol.job !== 'patrol' ||
        patrol.pirate ||
        patrol.combatMovement ||
        runtime.playerCombat ||
        runtime.playerChase ||
        runtime.piratePlayerChase ||
        !npcChaseReady(runtime, patrol)
      )
        return false;
      const playerPosition = options.navigation.getSnapshot().currentPosition;
      const initialDistance = distance(options.sectorNpcs.livePosition(patrol), playerPosition);
      if (
        !options.sectorNpcs.startPursuit(
          patrol,
          'player',
          PLAYER_ID,
          playerPosition,
          'Zoll-Abfangkurs'
        )
      )
        return false;
      runtime.piratePlayerChase = {
        attackerId: patrol.id,
        targetId: PLAYER_ID,
        initialDistance,
        playerCustoms: onFinished,
      };
      options.log('ZOLL > PATROUILLE NIMMT VERFOLGUNG AUF');
      return true;
    },
    pursueCustomsNpc: (patrol, target, resist, onFinished) => {
      if (
        patrol.job !== 'patrol' ||
        !target.smuggler ||
        patrol.combatMovement ||
        target.combatMovement ||
        !npcChaseReady(runtime, patrol) ||
        options.fieldOwnsContact?.(patrol) ||
        options.fieldOwnsContact?.(target)
      )
        return false;
      return startNpcAttack(runtime, patrol, target, { resist, onFinished });
    },
  };
}
function arenaEngagementActions(
  runtime: EngagementRuntime
): Pick<StarMapEngagementService, 'engageNpcsInArena'> {
  return {
    engageNpcsInArena: (attackerId, defenderId, arena) => {
      if (attackerId === defenderId) return false;
      const attacker = engagementNpc(runtime, attackerId);
      const defender = engagementNpc(runtime, defenderId);
      if (
        !attacker ||
        !defender ||
        attacker.hullHp <= 0 ||
        defender.hullHp <= 0 ||
        attacker.combatMovement ||
        defender.combatMovement ||
        (attacker.combatRecoverySeconds ?? 0) > 0 ||
        (defender.combatRecoverySeconds ?? 0) > 0 ||
        runtime.backgroundCombats.has(pairKey(attackerId, defenderId)) ||
        runtime.options.sectorNpcs.isTravelling(attacker) ||
        runtime.options.sectorNpcs.isTravelling(defender)
      )
        return false;
      beginBackgroundCombat(runtime, attacker, defender, arena);
      return true;
    },
  };
}
export function createStarMapEngagementService(
  options: StarMapEngagementOptions
): StarMapEngagementService {
  const runtime: EngagementRuntime = {
    options,
    playerChase: null,
    playerCombat: null,
    playerFleet: null,
    playerEnemy: null,
    piratePlayerChase: null,
    npcChases: new Map(),
    npcChaseCooldowns: new Map(),
    backgroundCombats: new Map(),
    finishedFieldDuels: [],
    attackScanAccumulator: 0,
  };

  return {
    playerRaidTarget: () => ({
      strength: combatProfileThreat(options.getPlayerCombatant()),
      cargoValue: 0,
    }),
    engageNpcNow: (npcId) => engageNpc(runtime, npcId),
    ...customsEngagementActions(runtime),
    engagePirateAmbush: (ids, locationId) =>
      startFreightAmbush(runtime, ids, locationId, beginPlayerCombat),
    engageNpcInArena: (npcId, arena, playerInitiated) =>
      engageNpc(runtime, npcId, arena, playerInitiated),
    ...arenaEngagementActions(runtime),
    patrolDistress: () => patrolDistress(runtime),
    interceptRaid: (id, targetId) => interceptRaid(runtime, id, targetId),
    attackNpc: (npcId) => attackNpc(runtime, npcId),
    syncPlayerPursuitTarget: () => syncPlayerPursuitTarget(runtime),
    tick: (deltaSeconds) => tickEngagements(runtime, deltaSeconds),
    activePlayerCombat: () => runtime.playerCombat,
    activePlayerFleet: () => runtime.playerFleet?.fleet ?? null,
    attackActiveFleetTarget: (npcId) => attackExistingPlayerFleetTarget(runtime, npcId),
    escapedFieldShipIds: () =>
      new Set([
        ...(runtime.playerFleet?.fleet.getSnapshot().escapedShipIds ?? []),
        ...[...runtime.backgroundCombats.values()].flatMap(
          (entry) => entry.fleet.fleet.getSnapshot().escapedShipIds
        ),
      ]),
    fieldCombat: (locationId, seed, bystanders) =>
      fieldCombat(runtime, locationId, seed, bystanders),
    hasFieldCombat: (locationId, seed) => hasFieldCombat(runtime, locationId, seed),
    syncFieldCombatTraffic: (locationId, seed, bodies) =>
      syncFieldCombatTraffic(runtime, locationId, seed, bodies),
    registerFieldCombatWreck: (locationId, seed, destroyedId, body) =>
      registerFieldCombatWreck(runtime, locationId, seed, destroyedId, body),
    removeFieldCombatWrecks: (ids) => removeFieldCombatWrecks(runtime, ids),
    finishedFieldCombatSnapshots: () => runtime.finishedFieldDuels,
    activeNpcCombatSnapshots: () =>
      [...runtime.backgroundCombats.values()].flatMap((entry) => {
        const snapshot = entry.fleet.fleet.getSnapshot();
        return [...snapshot.duels, ...snapshot.supporters];
      }),
    activePlayerEnemy: () => runtime.playerEnemy,
    restorePlayerCareerCombat(combat, enemyId) {
      if (runtime.playerCombat || runtime.playerEnemy) {
        throw new Error('A player combat is already active');
      }
      const enemy = engagementNpc(runtime, enemyId);
      if (!enemy || enemy.hullHp <= 0) throw new Error('Saved combat enemy unavailable');
      restorePlayerFleet(runtime, combat, enemy);
    },
    finishPlayerCombat: (boardingOutcome) => finishPlayerCombat(runtime, boardingOutcome),
  };
}
