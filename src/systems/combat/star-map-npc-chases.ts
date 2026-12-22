import type { ChaseRecord, EngagementRuntime } from './star-map-engagement-runtime-types';
import type { SectorNpcState } from '../../core/npc-types';
import { getShipDefinition } from '../ships';
import { distance, engagementRange } from './npc-engagement-geometry';

const FLEE_GAIN_REQUIRED = 520;
const CHASE_IDLE_SECONDS = 60;
const CHASE_MAX_SECONDS = 180;
const CHASE_PROGRESS_METERS = 8;
const CHASE_COOLDOWN_SECONDS = 30;

export function npcChaseFuelLow(npc: SectorNpcState): boolean {
  return npc.fuelUse > 0 && npc.fuel <= Math.max(0.1, npc.fuelCapacity * 0.1);
}

export function npcChaseReady(runtime: EngagementRuntime, npc: SectorNpcState): boolean {
  return !npcChaseFuelLow(npc) && !runtime.npcChaseCooldowns.has(npc.id);
}

export function cooldownNpcChase(runtime: EngagementRuntime, npc: SectorNpcState): void {
  runtime.npcChaseCooldowns.set(npc.id, CHASE_COOLDOWN_SECONDS);
}

export function updateNpcChaseCooldowns(runtime: EngagementRuntime, seconds: number): void {
  for (const [id, remaining] of runtime.npcChaseCooldowns) {
    if (remaining <= seconds) runtime.npcChaseCooldowns.delete(id);
    else runtime.npcChaseCooldowns.set(id, remaining - seconds);
  }
}

/** Measure best closing distance, not speed or movement along a map boundary. */
export function advanceChaseProgress(
  chase: ChaseRecord,
  currentDistance: number,
  seconds: number
): boolean {
  const dt = Number.isFinite(seconds) ? Math.max(0, seconds) : 0;
  const progress = chase.customsProgress ?? chase;
  progress.elapsedSeconds = (progress.elapsedSeconds ?? 0) + dt;
  progress.idleSeconds = (progress.idleSeconds ?? 0) + dt;
  const best = progress.bestDistance ?? chase.initialDistance;
  if (best - currentDistance >= CHASE_PROGRESS_METERS) {
    progress.bestDistance = currentDistance;
    progress.idleSeconds = 0;
  }
  return progress.idleSeconds >= CHASE_IDLE_SECONDS || progress.elapsedSeconds >= CHASE_MAX_SECONDS;
}

function engagementNpc(runtime: EngagementRuntime, id: string): SectorNpcState | null {
  return runtime.options.sectorNpcs.npcs.find((npc) => npc.id === id) ?? null;
}

function ownsNpcReaction(npc: SectorNpcState | null, opponentId: string): npc is SectorNpcState {
  return Boolean(
    npc &&
    npc.hullHp > 0 &&
    npc.retiredUntilDay === undefined &&
    npc.combatMovement &&
    npc.combatMovement.mode !== 'engaged' &&
    npc.combatMovement.targetKind === 'npc' &&
    npc.combatMovement.targetId === opponentId
  );
}

function releaseAbandonedChase(
  runtime: EngagementRuntime,
  attacker: SectorNpcState | null,
  target: SectorNpcState | null,
  chase: ChaseRecord,
  reason: string
): void {
  runtime.npcChases.delete(chase.attackerId);
  for (const [npc, opponentId] of [
    [attacker, chase.targetId],
    [target, chase.attackerId],
  ] as const) {
    if (!ownsNpcReaction(npc, opponentId)) continue;
    cooldownNpcChase(runtime, npc);
    runtime.options.sectorNpcs.recoverFromCombat(npc, reason);
  }
}

function civilianRaid(runtime: EngagementRuntime, chase: ChaseRecord) {
  const attacker = engagementNpc(runtime, chase.attackerId);
  const victim = engagementNpc(runtime, chase.targetId);
  if (
    !ownsNpcReaction(attacker, chase.targetId) ||
    !attacker.pirate ||
    attacker.combatMovement?.mode !== 'pursue' ||
    !ownsNpcReaction(victim, chase.attackerId) ||
    victim.pirate ||
    !['freighter', 'miner', 'salvager'].includes(victim.job)
  )
    return null;
  return { attacker, victim };
}

export function patrolDistress(runtime: EngagementRuntime) {
  return [...runtime.npcChases.values()]
    .filter((chase) => civilianRaid(runtime, chase))
    .map(({ attackerId, targetId }) => ({ attackerId, targetId }));
}

export function interceptRaid(runtime: EngagementRuntime, id: string, targetId: string) {
  const chase = runtime.npcChases.get(id);
  if (
    !chase ||
    chase.targetId !== targetId ||
    runtime.playerCombat ||
    runtime.playerChase ||
    runtime.options.getPlayerShip().role !== 'patrol'
  )
    return false;
  const raid = civilianRaid(runtime, chase);
  if (!raid) return false;
  runtime.options.navigation.startPursuit(
    id,
    runtime.options.sectorNpcs.livePosition(raid.attacker)
  );
  runtime.intervention = chase;
  runtime.options.log('NOTRUF > ' + raid.victim.name + ' · Abfangkurs auf ' + raid.attacker.name);
  return true;
}

export function approachRaid(runtime: EngagementRuntime): SectorNpcState | null {
  const chase = runtime.intervention;
  if (!chase) return null;
  const { navigation, sectorNpcs, log } = runtime.options;
  const nav = navigation.getSnapshot();
  if (nav.pursuitTargetId !== chase.attackerId || runtime.playerCombat || runtime.playerChase) {
    runtime.intervention = null;
    return null;
  }
  const raid = civilianRaid(runtime, chase);
  const ship = raid && getShipDefinition(raid.attacker.shipId);
  const player = runtime.options.getPlayerShip();
  if (
    !raid ||
    !ship ||
    runtime.npcChases.get(chase.attackerId) !== chase ||
    player.role !== 'patrol' ||
    runtime.options.patrolOnDuty?.() === false
  ) {
    navigation.stopPursuit();
    runtime.intervention = null;
    log('NOTRUF > Abfangfenster geschlossen');
    return null;
  }
  if (
    distance(nav.currentPosition, sectorNpcs.livePosition(raid.attacker)) >
    engagementRange(player, ship)
  )
    return null;
  runtime.intervention = null;
  releaseAbandonedChase(runtime, raid.attacker, raid.victim, chase, 'Patrouille greift ein');
  log('NOTRUF > ' + raid.victim.name + ' entkommen · Pirat abgefangen');
  return raid.attacker;
}

/** Saved NPC poses may outlive the transient chase owner after a scene restart. */
export function recoverOrphanedNpcChases(runtime: EngagementRuntime): void {
  for (const npc of runtime.options.sectorNpcs.npcs) {
    const movement = npc.combatMovement;
    if (!movement || movement.mode === 'engaged') continue;
    if (npc.hullHp <= 0 || npc.retiredUntilDay !== undefined) continue;
    const targetId = movement.targetId;
    const owned =
      movement.targetKind === 'npc'
        ? runtime.npcChases.get(npc.id)?.targetId === targetId ||
          runtime.npcChases.get(targetId)?.targetId === npc.id
        : runtime.playerChase?.targetId === npc.id ||
          runtime.piratePlayerChase?.attackerId === npc.id;
    if (owned) continue;
    cooldownNpcChase(runtime, npc);
    runtime.options.sectorNpcs.recoverFromCombat(npc, 'Verwaiste Verfolgung beendet');
  }
}

function settleChaseContact(
  runtime: EngagementRuntime,
  attacker: SectorNpcState,
  target: SectorNpcState,
  chase: ChaseRecord,
  beginBackgroundCombat: (
    runtime: EngagementRuntime,
    attacker: SectorNpcState,
    target: SectorNpcState
  ) => void
): void {
  if (chase.customs && !chase.customs.resist) {
    releaseAbandonedChase(runtime, attacker, target, chase, 'Zollpatrouille hat Schiff eingeholt');
    chase.customs.onFinished('caught');
    return;
  }
  beginBackgroundCombat(runtime, attacker, target);
  if (!runtime.npcChases.has(chase.attackerId)) {
    chase.customs?.onFinished('resisted');
    return;
  }
  releaseAbandonedChase(runtime, attacker, target, chase, 'Gefecht nicht verfügbar');
  chase.customs?.onFinished('interrupted');
}
export function updateNpcChases(
  runtime: EngagementRuntime,
  beginBackgroundCombat: (
    runtime: EngagementRuntime,
    attacker: SectorNpcState,
    target: SectorNpcState
  ) => void,
  deltaSeconds: number
): void {
  for (const chase of [...runtime.npcChases.values()]) {
    const attacker = engagementNpc(runtime, chase.attackerId);
    const target = engagementNpc(runtime, chase.targetId);
    if (
      !ownsNpcReaction(attacker, chase.targetId) ||
      attacker.combatMovement?.mode !== 'pursue' ||
      !ownsNpcReaction(target, chase.attackerId)
    ) {
      releaseAbandonedChase(runtime, attacker, target, chase, 'Abfangversuch beendet');
      chase.customs?.onFinished('interrupted');
      continue;
    }
    const attackerShip = getShipDefinition(attacker.shipId);
    const targetShip = getShipDefinition(target.shipId);
    if (!attackerShip || !targetShip) {
      releaseAbandonedChase(runtime, attacker, target, chase, 'Ziel nicht verfügbar');
      chase.customs?.onFinished('interrupted');
      continue;
    }
    const attackerPosition = runtime.options.sectorNpcs.livePosition(attacker);
    const targetPosition = runtime.options.sectorNpcs.livePosition(target);
    const currentDistance = distance(attackerPosition, targetPosition);
    if (currentDistance <= engagementRange(attackerShip, targetShip)) {
      settleChaseContact(runtime, attacker, target, chase, beginBackgroundCombat);
      continue;
    }
    const escaped =
      target.combatMovement?.mode === 'flee' &&
      currentDistance >= chase.initialDistance + FLEE_GAIN_REQUIRED;
    const lowFuel = npcChaseFuelLow(attacker) || npcChaseFuelLow(target);
    if (escaped || lowFuel || advanceChaseProgress(chase, currentDistance, deltaSeconds)) {
      const reason = lowFuel ? 'Treibstoffreserve erreicht' : 'Abfangversuch beendet';
      releaseAbandonedChase(runtime, attacker, target, chase, reason);
      chase.customs?.onFinished('escaped');
    }
  }
}
