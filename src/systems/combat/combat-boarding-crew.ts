import type { BoardingUnitTemplate } from '../../core/boarding-types';
import type { CrewDefinition, CrewMember } from '../../core/crew-types';
import type { ShipDefinition } from '../../core/ship-types';
import { isUncrewedDrone } from '../../core/security-drone';
import { crewMemberToBoardingUnit } from '../boarding/crew-boarding-adapter';
import { createCrewMember } from '../crew/crew-performance';
import { npcCombatSkill } from '../../core/npc-types';
import { crewDefinitionsFromCaptain, npcCaptainDefinition } from '../../data/crew/npc-crew';
import { getShipDefinition } from '../ships/ship-registry';
import type { StrategicCombatantSetup } from './strategic-combat-types';

/** Manual duels and NPC rosters share the same captain-copy implementation. */
export function shipCrewFromCaptain(ship: ShipDefinition, captain: CrewDefinition): CrewMember[] {
  const profile = createCrewMember(captain);
  return crewDefinitionsFromCaptain(ship, {
    ...captain,
    combatSkills: profile.combatSkills,
    personalEquipment: profile.personalEquipment,
  }).map(createCrewMember);
}

export function npcShipCrew(ship: ShipDefinition, id: string, name: string, skill: number) {
  return shipCrewFromCaptain(ship, npcCaptainDefinition(id, name, skill));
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
  const skill = npcCombatSkill({ aggression: setup.aiAggression ?? 50 });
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
