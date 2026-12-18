import type {
  BoardingOutcome,
  BoardingUnit,
  CreateBoardingEncounterOptions,
} from '../../core/boarding-types';
import { boardingMapById } from '../../data/boarding/boarding-maps';
import { MAX_AP, createUnit, defaultMap } from './boarding-tactical-rules';

export function createBoardingEncounterState(options: CreateBoardingEncounterOptions) {
  const selectedMap = options.mapId ? boardingMapById(options.mapId) : null;
  const map = options.restore?.map ?? selectedMap ?? defaultMap(options.seed);
  const templates = [...options.playerUnits, ...options.enemyUnits];
  const units = options.restore
    ? options.restore.units.map((unit) => ({
        ...unit,
        portraitAssetUrl:
          templates.find((template) => template.id === unit.id && template.team === unit.team)
            ?.portraitAssetUrl ?? null,
        overwatchTarget: unit.overwatchTarget ? { ...unit.overwatchTarget } : null,
      }))
    : templates.map(createUnit);
  const doorStates = options.restore
    ? { ...options.restore.doorStates }
    : Object.fromEntries(map.doors.map((door) => [door.id, false]));
  return { map, units, doorStates };
}

export function boardingEncounterOutcome(
  units: readonly BoardingUnit[],
  current: BoardingOutcome
): BoardingOutcome {
  const active = units.filter((unit) => unit.hp > 0 && !unit.withdrawn);
  if (!active.some((unit) => unit.team === 'player')) {
    return units.some((unit) => unit.team === 'player' && unit.withdrawn) ? 'retreat' : 'enemy_win';
  }
  if (!active.some((unit) => unit.team === 'enemy')) {
    return units.some((unit) => unit.team === 'enemy' && unit.withdrawn) ? 'retreat' : 'player_win';
  }
  return current;
}

export function resetBoardingUnitForTurn(unit: BoardingUnit): void {
  unit.ap = MAX_AP;
  unit.combatUsed = false;
  unit.overwatch = false;
  unit.overwatchTarget = null;
  unit.suppressed = false;
  unit.reactionUsed = false;
}
