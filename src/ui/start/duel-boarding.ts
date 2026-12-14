import type { StrategicCombatantSetup } from '../../systems/combat';
import { combatBoardingCrew } from '../../systems/combat/combat-boarding-crew';
import { createBoardingTacticalService } from '../../systems/boarding/boarding-tactical-service';
import type { CrewBoardingEncounter } from '../../systems/boarding/crew-boarding-adapter';

export function createDuelBoardingEncounter(
  player: StrategicCombatantSetup,
  enemy: StrategicCombatantSetup,
  seed: number,
  settings: { readonly mapId?: string; readonly playerAttacks?: boolean } = {}
): CrewBoardingEncounter {
  const tactical = createBoardingTacticalService({
    seed,
    ...(settings.mapId ? { mapId: settings.mapId } : {}),
    playerUnits: combatBoardingCrew(player).map((unit) => ({
      ...unit,
      id: player.id + ':' + unit.id,
      team: 'player',
    })),
    enemyUnits: combatBoardingCrew(enemy).map((unit) => ({
      ...unit,
      id: enemy.id + ':' + unit.id,
      team: 'enemy',
    })),
    allowRetreat: settings.playerAttacks !== false,
  });
  return {
    tactical: Object.assign(tactical, { restoreCheckpoint: () => false }),
    settle: () => tactical.getSnapshot(),
  };
}
