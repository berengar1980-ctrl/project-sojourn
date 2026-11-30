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
