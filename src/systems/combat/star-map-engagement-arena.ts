import type { SectorNpcState } from '../../core/npc-types';
import type { EngagementRuntime } from './star-map-engagement-runtime-types';
import type { StarMapEngagementService } from './star-map-engagement-contract';
import type { StrategicCombatArenaOptions } from './strategic-combat-service';
import { pairKey } from './npc-engagement-geometry';

export function arenaEngagementActions(
  runtime: EngagementRuntime,
  beginBackgroundCombat: (
    runtime: EngagementRuntime,
    attacker: SectorNpcState,
    defender: SectorNpcState,
    arena?: StrategicCombatArenaOptions
  ) => void
): Pick<StarMapEngagementService, 'engageNpcsInArena'> {
  return {
    engageNpcsInArena: (attackerId, defenderId, arena) => {
      if (attackerId === defenderId) return false;
      const attacker = runtime.options.sectorNpcs.npcs.find((npc) => npc.id === attackerId);
      const defender = runtime.options.sectorNpcs.npcs.find((npc) => npc.id === defenderId);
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
