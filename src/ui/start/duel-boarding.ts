import type { BoardingUnitTemplate } from '../../core/boarding-types';
import {
  personalRangedProfiles,
  personalMeleeProfiles,
} from '../../systems/boarding/boarding-personal-profiles';
import type { StrategicCombatantSetup } from '../../systems/combat';
import { combatBoardingCrew } from '../../systems/combat/combat-boarding-crew';
import { createBoardingTacticalService } from '../../systems/boarding/boarding-tactical-service';
import type { CrewBoardingEncounter } from '../../systems/boarding/crew-boarding-adapter';

export interface DuelSoldierLoadout {
  readonly rangedId?: string;
  readonly meleeId?: string;
  readonly armorColor?: string;
}
export type DuelBoardingLoadouts = readonly [
  Readonly<Record<string, DuelSoldierLoadout>>,
  Readonly<Record<string, DuelSoldierLoadout>>,
];

export function equipDuelSoldier(
  unit: BoardingUnitTemplate,
  loadout: DuelSoldierLoadout | undefined
): BoardingUnitTemplate {
  const ranged = loadout?.rangedId;
  const melee = loadout?.meleeId;
  const color = loadout?.armorColor;
  return {
    ...unit,
    ...(ranged && Object.hasOwn(personalRangedProfiles, ranged)
      ? { weapon: personalRangedProfiles[ranged] }
      : {}),
    ...(melee && Object.hasOwn(personalMeleeProfiles, melee)
      ? { meleeWeapon: personalMeleeProfiles[melee] }
      : {}),
    ...(color && /^#[0-9a-f]{6}$/i.test(color) ? { armorColor: color } : {}),
  };
}

export function createDuelBoardingEncounter(
  player: StrategicCombatantSetup,
  enemy: StrategicCombatantSetup,
  seed: number,
  settings: {
    readonly mapId?: string;
    readonly playerAttacks?: boolean;
    readonly loadouts?: DuelBoardingLoadouts;
  } = {}
): CrewBoardingEncounter {
  const tactical = createBoardingTacticalService({
    seed,
    ...(settings.mapId ? { mapId: settings.mapId } : {}),
    playerUnits: combatBoardingCrew(player).map((unit) => ({
      ...equipDuelSoldier(unit, settings.loadouts?.[0][unit.id]),
      id: player.id + ':' + unit.id,
      team: 'player',
    })),
    enemyUnits: combatBoardingCrew(enemy).map((unit) => ({
      ...equipDuelSoldier(unit, settings.loadouts?.[1][unit.id]),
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
