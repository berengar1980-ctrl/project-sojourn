import type {
  BoardingUnitTemplate,
  EmergencyBoardingMission,
  EmergencyLoot,
} from '../../core/boarding-types';
import type { SectorSalvageEvent } from '../../core/salvage-types';
import { boardingWreckDecks } from '../../data/boarding/boarding-maps';
import { createMulberryRandom } from '../../core/seeded-random';
import { boardingNavigationDistances } from '../boarding/boarding-geometry';
import {
  personalMeleeProfile,
  personalRangedProfile,
} from '../boarding/boarding-personal-profiles';
import { getShipComponent } from '../ships/ship-component-service';
import { sectorSalvageEventComponent } from './salvage-event-field-generator';

export function emergencySalvagePlan(event: SectorSalvageEvent, cargoFree: number) {
  const random = createMulberryRandom(event.fieldSeed ^ 0x7e41);
  const map = boardingWreckDecks[Math.floor(random() * boardingWreckDecks.length)]!;
  const roundLimit = 15 + Math.floor(random() * 11);
  const enemyUnits: BoardingUnitTemplate[] = [];
  if (random() < 0.35) {
    for (let index = 0, count = 2 + Math.floor(random() * 2); index < count; index++) {
      enemyUnits.push({
        id: 'emergency-raider-' + index,
        name: 'Korsar ' + (index + 1),
        team: 'enemy',
        hp: 9,
        armor: 2,
        rangedSkill: 48,
        meleeSkill: 46,
        weapon: personalRangedProfile(index % 2 ? 'autogun' : 'autopistol'),
        meleeWeapon: personalMeleeProfile('combat_knife'),
      });
    }
  }
  const distances = boardingNavigationDistances(map, map.extraction!);
  const sites = Object.entries(distances).filter(([, distance]) => distance >= 4 && distance <= 16);
  const loot: EmergencyLoot[] = [];
  for (let index = 0; index < 5 && sites.length > 0; index++) {
    const [key] = sites.splice(Math.floor(random() * sites.length), 1)[0]!;
    const [q = 0, r = 0] = key.split(',').map(Number);
    const candidate = sectorSalvageEventComponent({
      ...event,
      specialComponent: true,
      fieldSeed: Math.floor(random() * 0x7fffffff),
    });
    if (!candidate) continue;
    const definition = getShipComponent(candidate.type, candidate.componentId);
    if (!definition) continue;
    const holder = enemyUnits[index];
    loot.push({
      id: event.id + ':loot:' + index,
      type: candidate.type,
      componentId: candidate.componentId,
      name: definition.name,
      cargoTons: candidate.cargoTons,
      q,
      r,
      ...(holder && random() < 0.4 ? { holderId: holder.id } : {}),
    });
  }
  const mission: EmergencyBoardingMission = { roundLimit, cargoFree, loot };
  return { mapId: map.id, enemyUnits, mission };
}
