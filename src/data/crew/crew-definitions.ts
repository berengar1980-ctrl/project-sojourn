import type { CrewDefinition } from '../../core/crew-types';
import { crewDefinitions1 } from './crew-definitions-1';
import { crewDefinitions2 } from './crew-definitions-2';
import { crewDefinitions3 } from './crew-definitions-3';
/** Shared story cast. Campaigns reference these identities, not campaign-local copies. */
export const storyCharacters = {
  voss: { name: 'Voss', portraitAssetUrl: '/crew/prison_voss.webp' },
  kessler: { name: 'Kessler', portraitAssetUrl: '/crew/kessler.webp' },
} as const;

export const kessler: CrewDefinition = {
  id: 'kessler',
  name: storyCharacters.kessler.name,
  title: 'Infanterieveteran des Direktorums',
  share: 0,
  socialTraits: {
    loyalty: 0,
    order: 2,
    duty: 2,
    risk: 1,
    empathy: 0,
    faith: 0,
    cunning: 1,
    trust: -1,
  },
  skills: {
    piloting: 35,
    sensors: 45,
    weapons: 70,
    engineering: 25,
    salvage: 35,
    mining: 20,
    logistics: 35,
  },
  combatSkills: { ranged: 80, melee: 75 },
};

export const crewDefinitions = [
  ...crewDefinitions1,
  ...crewDefinitions2,
  ...crewDefinitions3,
] as const;

export function crewDefinitionById(id: string): CrewDefinition | null {
  if (id === kessler.id) return kessler;
  return crewDefinitions.find((definition) => definition.id === id) ?? null;
}
