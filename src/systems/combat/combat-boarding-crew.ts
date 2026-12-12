import type { BoardingUnitTemplate } from '../../core/boarding-types';
import type { CrewDefinition, CrewMember } from '../../core/crew-types';
import type { ShipDefinition } from '../../core/ship-types';
import { isUncrewedDrone } from '../../core/security-drone';
import { crewMemberToBoardingUnit } from '../boarding/crew-boarding-adapter';
import { createCrewMember, crewCapacity, defaultCrewEquipment } from '../crew/crew-performance';
import { getShipDefinition } from '../ships/ship-registry';
import type { StrategicCombatantSetup } from './strategic-combat-types';

/** Captain occupies one station; the rest start with identical skills and equipment. */
export function shipCrewFromCaptain(ship: ShipDefinition, captain: CrewDefinition): CrewMember[] {
  if (isUncrewedDrone(captain.id, ship.id)) return [];
  const profile = createCrewMember(captain);
  return Array.from({ length: crewCapacity(ship) }, (_, index) =>
    createCrewMember({
      ...captain,
      id: index === 0 ? captain.id : captain.id + ':crew-' + index,
      name: index === 0 ? captain.name : 'Crew ' + index,
      title: index === 0 ? captain.title : 'Crew',
      combatSkills: { ...profile.combatSkills },
      personalEquipment: { ...profile.personalEquipment },
    })
  );
}

/** NPC proficiency is currently the existing captain skill, not a second balance table. */
export function npcShipCrew(ship: ShipDefinition, id: string, name: string, skill: number) {
  return shipCrewFromCaptain(ship, {
    id,
    name,
    title: 'Kapitän',
    share: 0,
    socialTraits: {
      loyalty: 0,
      order: 0,
      duty: 0,
      risk: 0,
      empathy: 0,
      faith: 0,
      cunning: 0,
      trust: 0,
    },
    skills: {
      piloting: skill,
      sensors: skill,
      weapons: skill,
      engineering: skill,
      mining: skill,
      salvage: skill,
      logistics: skill,
    },
    combatSkills: { ranged: skill, melee: skill },
    personalEquipment: defaultCrewEquipment,
  });
}

export function boardingCrewUnits(crew: readonly CrewMember[]): BoardingUnitTemplate[] {
  return crew
    .map(crewMemberToBoardingUnit)
    .filter((unit): unit is BoardingUnitTemplate => unit !== null)
    .map((unit) => ({ ...unit, team: 'enemy' }));
}

/** Older setups and synthetic test ships have no explicit crew; keep a deterministic fallback. */
export function combatBoardingCrew(
  setup: Pick<StrategicCombatantSetup, 'id' | 'name' | 'shipId' | 'boardingCrew' | 'aiAggression'>
): readonly BoardingUnitTemplate[] {
  if (isUncrewedDrone(setup.id, setup.shipId)) return [];
  if (setup.boardingCrew) return setup.boardingCrew;
  const ship = getShipDefinition(setup.shipId);
  if (!ship) return [];
  const skill = 35 + (setup.aiAggression ?? 50) * 0.5;
  return boardingCrewUnits(npcShipCrew(ship, setup.id, setup.name, skill));
}

/** Same strength model for the tactical decision and the abstract NPC outcome. */
export function boardingStrength(setup: StrategicCombatantSetup): number {
  return combatBoardingCrew(setup).reduce((sum, unit) => {
    const hp = Math.max(0, unit.hp ?? 10) / Math.max(1, unit.maxHp ?? 10);
    const skill = ((unit.rangedSkill ?? 50) + (unit.meleeSkill ?? 45)) / 200;
    const gear = ((unit.weapon?.damage ?? 3) + (unit.meleeWeapon?.damage ?? 3)) / 6;
    return sum + hp * (0.25 + skill) * (0.75 + gear * 0.25 + (unit.armor ?? 0) * 0.1);
  }, 0);
}

export function boardingVictoryChance(
  ours: StrategicCombatantSetup,
  theirs: StrategicCombatantSetup
) {
  const own = boardingStrength(ours);
  const enemy = boardingStrength(theirs);
  return own > 0 ? own / Math.max(own + enemy, 1e-9) : 0;
}
