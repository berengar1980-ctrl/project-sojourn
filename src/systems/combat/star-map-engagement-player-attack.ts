import { ignoredByPirateRaids } from '../npcs/npc-raid-risk';
import { getShipDefinition } from '../ships';
import { distance, engagementRange } from './npc-engagement-geometry';
import { advanceChaseProgress, cooldownNpcChase, npcChaseFuelLow } from './star-map-npc-chases';
import type { SectorNpcState } from '../../core/npc-types';
import type { StrategicCombatArenaOptions } from './strategic-combat-service';
import type { EngagementRuntime } from './star-map-engagement-runtime-types';

function attackActivePlayerFleet(
  runtime: EngagementRuntime,
  target: SectorNpcState,
  arena: StrategicCombatArenaOptions
): boolean {
  const encounter = runtime.playerFleet;
  if (!encounter || !encounter.fleet.getActor('player')) return false;
  const joinsBattle = !encounter.fleet.getActor(target.id);
  if (!encounter.attackPlayerTarget(target, arena)) return false;
  if (joinsBattle)
    runtime.options.sectorNpcs.markEngaged(target, 'player', 'player', 'Gefecht mit Spieler');
  runtime.options.onPlayerAttack?.(target);
  runtime.options.log('COMBAT > ANGRIFFSZIEL · ' + target.name.toUpperCase());
  return true;
}

export function attackExistingPlayerFleetTarget(
  runtime: EngagementRuntime,
  npcId: string
): boolean {
  if (runtime.options.getPlayerShip().role === 'allrounder') return false;
  const encounter = runtime.playerFleet;
  const target = encounter?.members.get(npcId);
  const actor = encounter?.fleet.getActor(npcId);
  if (!encounter || !target || !actor) return false;
  const arena = encounter.combat.getArena();
  return attackActivePlayerFleet(runtime, target, {
    ...arena,
    defenderPosition: { x: actor.position.x, y: actor.position.y },
    defenderHeadingRadians: actor.headingRadians,
    defenderVelocity: { x: actor.velocity.x, y: actor.velocity.y },
  });
}

export function attackPlayerFleetNpc(
  runtime: EngagementRuntime,
  target: SectorNpcState,
  arena: StrategicCombatArenaOptions
): boolean {
  return attackActivePlayerFleet(runtime, target, arena);
}

const PLAYER_ID = 'player';
const NPC_ATTACK_SCAN_RANGE = 650;
const FLEE_GAIN_REQUIRED = 520;

type BeginPlayerCombat = (
  runtime: EngagementRuntime,
  target: SectorNpcState,
  arena?: StrategicCombatArenaOptions,
  playerInitiated?: boolean
) => void;

function engagementNpc(runtime: EngagementRuntime, id: string): SectorNpcState | null {
  return runtime.options.sectorNpcs.npcs.find((npc) => npc.id === id) ?? null;
}

function completeInboundChase(
  runtime: EngagementRuntime,
  outcome: 'caught' | 'escaped' | 'interrupted'
): void {
  const chase = runtime.piratePlayerChase;
  runtime.piratePlayerChase = null;
  chase?.playerCustoms?.(outcome);
}

function inboundChaseBlocked(
  runtime: EngagementRuntime,
  pirate: NonNullable<ReturnType<typeof engagementNpc>>,
  customs: boolean
): boolean {
  return (
    runtime.options.mayInterceptPlayer?.(pirate) === false ||
    (pirate.pirate === true && !customs && ignoredByPirateRaids(runtime.options.getPlayerShip()))
  );
}

export function updatePiratePlayerChase(
  runtime: EngagementRuntime,
  deltaSeconds: number,
  beginPlayerCombat: BeginPlayerCombat
): void {
  const chase = runtime.piratePlayerChase;
  if (!chase || runtime.playerCombat) return;
  const pirate = engagementNpc(runtime, chase.attackerId);
  if (
    !pirate ||
    pirate.hullHp <= 0 ||
    pirate.retiredUntilDay !== undefined ||
    pirate.combatMovement?.mode !== 'pursue' ||
    pirate.combatMovement.targetKind !== 'player' ||
    pirate.combatMovement.targetId !== PLAYER_ID
  ) {
    completeInboundChase(runtime, 'interrupted');
    return;
  }
  if (inboundChaseBlocked(runtime, pirate, chase.playerCustoms !== undefined)) {
    runtime.options.sectorNpcs.recoverFromCombat(pirate, 'Abfangkurs beendet');
    cooldownNpcChase(runtime, pirate);
    completeInboundChase(runtime, 'interrupted');
    return;
  }
  const playerPosition = runtime.options.navigation.getSnapshot().currentPosition;
  const piratePosition = runtime.options.sectorNpcs.livePosition(pirate);
  const pirateShip = getShipDefinition(pirate.shipId);
  const playerShip = runtime.options.getPlayerShip();
  if (!pirateShip) {
    runtime.options.sectorNpcs.recoverFromCombat(pirate, 'Ziel nicht verfügbar');
    completeInboundChase(runtime, 'interrupted');
    return;
  }
  const currentDistance = distance(piratePosition, playerPosition);
  if (currentDistance <= engagementRange(pirateShip, playerShip)) {
    runtime.piratePlayerChase = null;
    if (chase.playerCustoms) {
      runtime.options.sectorNpcs.recoverFromCombat(pirate, 'Zollpatrouille hat Schiff eingeholt');
      cooldownNpcChase(runtime, pirate);
      chase.playerCustoms('caught');
    } else beginPlayerCombat(runtime, pirate);
    return;
  }
  if (
    currentDistance >=
      (chase.playerCustoms
        ? chase.initialDistance + FLEE_GAIN_REQUIRED
        : NPC_ATTACK_SCAN_RANGE * 2.2) ||
    npcChaseFuelLow(pirate) ||
    advanceChaseProgress(chase, currentDistance, deltaSeconds)
  ) {
    runtime.options.sectorNpcs.recoverFromCombat(pirate, 'Abfangversuch beendet');
    cooldownNpcChase(runtime, pirate);
    completeInboundChase(runtime, 'escaped');
  }
}

export function updatePlayerChase(
  runtime: EngagementRuntime,
  beginPlayerCombat: BeginPlayerCombat
): void {
  const chase = runtime.playerChase;
  if (!chase || runtime.playerCombat || runtime.options.inStarMap?.() === false) return;
  const target = engagementNpc(runtime, chase.targetId);
  const navigation = runtime.options.navigation.getSnapshot();
  if (!target || target.hullHp <= 0 || target.retiredUntilDay !== undefined) {
    runtime.options.navigation.stopPursuit();
    runtime.playerChase = null;
    return;
  }
  if (navigation.pursuitTargetId !== chase.targetId) {
    if (
      target.combatMovement?.targetKind === 'player' &&
      target.combatMovement.mode !== 'engaged'
    ) {
      runtime.options.sectorNpcs.recoverFromCombat(target, 'Verfolgung beendet');
      cooldownNpcChase(runtime, target);
    }
    runtime.playerChase = null;
    return;
  }

  const playerPosition = runtime.options.navigation.getSnapshot().currentPosition;
  const targetPosition = runtime.options.sectorNpcs.livePosition(target);
  const currentDistance = distance(playerPosition, targetPosition);
  const playerShip = runtime.options.getPlayerShip();
  const npcShip = getShipDefinition(target.shipId);
  if (!npcShip) {
    runtime.options.navigation.stopPursuit();
    runtime.options.sectorNpcs.recoverFromCombat(target, 'Verfolgung beendet');
    runtime.playerChase = null;
    return;
  }
  if (currentDistance <= engagementRange(playerShip, npcShip)) {
    beginPlayerCombat(runtime, target, undefined, true);
    return;
  }
  if (
    runtime.options.sectorNpcs.combatMode(target) === 'flee' &&
    currentDistance >= chase.initialDistance + FLEE_GAIN_REQUIRED
  ) {
    runtime.options.navigation.stopPursuit();
    runtime.options.sectorNpcs.recoverFromCombat(target, 'Flucht gelungen');
    runtime.options.log('COMBAT > ZIEL IST ENTKOMMEN');
    runtime.playerChase = null;
  }
}
