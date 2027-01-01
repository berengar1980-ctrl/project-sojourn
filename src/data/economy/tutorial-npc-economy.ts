import type { SectorNpcState } from '../../core/npc-types';
import { createSectorNpcEconomyStates } from './sector-npc-economy';

const assignments = [
  { job: 'freighter', home: 'tutorial-colony' },
  { job: 'freighter', home: 'tutorial-industry' },
  {
    job: 'miner',
    home: 'tutorial-mining-colony',
    work: 'tutorial-belt-1',
    resources: ['ferrite', 'silicite', 'carbon', 'sulfur'],
  },
  {
    job: 'miner',
    home: 'tutorial-mining-colony',
    work: 'tutorial-belt-2',
    resources: ['cuprium', 'kharvium', 'cobaltite'],
  },
  {
    job: 'salvager',
    home: 'tutorial-station',
    work: 'tutorial-wreck-1',
    resources: ['spare-parts', 'ship-parts', 'ferrite'],
  },
  {
    job: 'salvager',
    home: 'tutorial-industry',
    work: 'tutorial-wreck-2',
    resources: ['machine-parts', 'electronics', 'steel'],
  },
  { job: 'patrol', home: 'tutorial-station' },
  { job: 'patrol', home: 'tutorial-prison' },
] as const;

export function createTutorialNpcEconomyStates(): SectorNpcState[] {
  const available = createSectorNpcEconomyStates().filter((npc) => !npc.pirate && !npc.smuggler);
  return assignments.map((assignment) => {
    const index = available.findIndex((npc) => npc.job === assignment.job);
    const npc = available.splice(index, 1)[0]!;
    return {
      ...npc,
      locationId: assignment.home,
      homePortId: assignment.home,
      ...('work' in assignment ? { workLocationId: assignment.work } : {}),
      workResourceIds: 'resources' in assignment ? [...assignment.resources] : [],
    };
  });
}
