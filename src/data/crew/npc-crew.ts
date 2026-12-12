import { defaultCrewEquipment, type CrewDefinition } from '../../core/crew-types';
import { npcCombatSkill, type SectorNpcState } from '../../core/npc-types';
import { isUncrewedDrone } from '../../core/security-drone';
import type { ShipDefinition } from '../../core/ship-types';
import { shipCrewCapacity } from '../ships/ship-role-profiles';

export function npcCaptainDefinition(id: string, name: string, skill: number): CrewDefinition {
  return {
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
  };
}

/** One captain occupies a station; every other station receives an independent copy. */
export function crewDefinitionsFromCaptain(
  ship: ShipDefinition,
  captain: CrewDefinition
): CrewDefinition[] {
  if (isUncrewedDrone(captain.id, ship.id)) return [];
  return Array.from({ length: shipCrewCapacity(ship) }, (_, index) => ({
    ...captain,
    id: index === 0 ? captain.id : captain.id + ':crew-' + index,
    name: index === 0 ? captain.name : 'Crew ' + index,
    title: index === 0 ? captain.title : 'Crew',
    socialTraits: { ...captain.socialTraits },
    skills: { ...captain.skills },
    ...(captain.combatSkills ? { combatSkills: { ...captain.combatSkills } } : {}),
    ...(captain.personalEquipment ? { personalEquipment: { ...captain.personalEquipment } } : {}),
  }));
}

/** Called when a ship is assigned, including a replacement or a hull upgrade. */
export function assignNpcCrew(npc: SectorNpcState, ship: ShipDefinition): SectorNpcState {
  npc.npcCrew = crewDefinitionsFromCaptain(
    ship,
    npcCaptainDefinition(npc.id, npc.name, npcCombatSkill(npc))
  );
  return npc;
}

/** Legacy saves and scenario copies may not yet have a roster for their new identity. */
export function ensureNpcCrew(
  npc: SectorNpcState,
  ship: ShipDefinition
): readonly CrewDefinition[] {
  const capacity = isUncrewedDrone(npc.id, ship.id) ? 0 : shipCrewCapacity(ship);
  const crew = npc.npcCrew;
  if (crew?.length === capacity) {
    if (capacity === 0) return crew;
    const captain = crew[0];
    if (
      captain?.id === npc.id &&
      captain.name === npc.name &&
      captain.skills.piloting === npcCombatSkill(npc)
    )
      return crew;
  }
  return assignNpcCrew(npc, ship).npcCrew!;
}
