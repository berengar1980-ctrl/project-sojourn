import type { StrategicCombatantSetup } from '../../systems/combat';
import { combatBoardingCrew } from '../../systems/combat/combat-boarding-crew';
import { createBoardingTacticalService } from '../../systems/boarding/boarding-tactical-service';
import type { CrewBoardingEncounter } from '../../systems/boarding/crew-boarding-adapter';

export function createDuelBoardingEncounter(
  player: StrategicCombatantSetup,
  enemy: StrategicCombatantSetup,
  seed: number
): CrewBoardingEncounter {
  const tactical = createBoardingTacticalService({
    seed,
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
    allowRetreat: true,
  });
  return {
    tactical: Object.assign(tactical, { restoreCheckpoint: () => false }),
    settle: () => tactical.getSnapshot(),
  };
}
