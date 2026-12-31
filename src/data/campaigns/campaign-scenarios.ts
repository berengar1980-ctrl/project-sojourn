import type { WorldMap } from '../../core/world-types';
import type { PortDefinition } from '../../core/port-types';
import type { CampaignDefinition } from '../../core/campaign-types';
import type { SectorNpcState } from '../../core/npc-types';
import type { PortraitId } from '../../core/player-profile';
import { narrowsSector } from '../maps/narrows-sector';
import { tutorialCluster } from '../maps/tutorial-cluster';
import { sectorPorts } from '../ports/sector-ports';
import { tutorialPorts } from '../ports/tutorial-ports';
import { createSectorNpcEconomyStates } from '../economy/sector-npc-economy';
import { createTutorialNpcEconomyStates } from '../economy/tutorial-npc-economy';
import { createCareerCastNpcs } from '../economy/career-cast-npcs';
import { campaignPackages } from './manifest';

export interface CampaignScenario {
  readonly world: WorldMap;
  readonly ports: readonly PortDefinition[];
  readonly packages: readonly CampaignDefinition[];
  readonly directoratePorts: ReadonlySet<string>;
  replacementPopulation?(): SectorNpcState[];
  createPopulation(portrait?: PortraitId): SectorNpcState[];
}
export const mainScenario: CampaignScenario = {
  world: narrowsSector,
  ports: sectorPorts,
  packages: campaignPackages,
  directoratePorts: new Set(['haven', 'vigil-station', 'karth-industrial', 'helix-shipyards']),
  createPopulation: (portrait) => [
    ...createSectorNpcEconomyStates(),
    ...(portrait === undefined ? [] : createCareerCastNpcs(portrait)),
  ],
};
export const tutorialScenario: CampaignScenario = {
  world: tutorialCluster,
  ports: tutorialPorts,
  packages: [],
  directoratePorts: new Set(['tutorial-colony', 'tutorial-prison']),
  replacementPopulation: createTutorialNpcEconomyStates,
  createPopulation: createTutorialNpcEconomyStates,
};
export function scenarioForWorld(id: string): CampaignScenario {
  if (id === mainScenario.world.id) return mainScenario;
  if (id === tutorialScenario.world.id) return tutorialScenario;
  throw new Error('Unbekanntes Kampagnensystem: ' + id);
}
