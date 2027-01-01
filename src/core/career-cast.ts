import type { EconomyResourceId } from './economy-types';
import type { NpcJob } from './npc-types';
import { PORTRAIT_DEFAULTS, type PortraitId } from './player-profile';

export const CAREER_STARTER_SHIP_ID = 'allrounder-30m-light-01';
export const CAREER_STARTER_SHIP_CLASS = 'MULE-30';

export interface CareerCastMember {
  readonly id: string;
  readonly portraitId: PortraitId;
  readonly captainName: string;
  readonly shipName: string;
  readonly homePortId: string;
  readonly preferredShipId: string;
  readonly job: Exclude<NpcJob, 'pirate'>;
  readonly workLocationId?: string;
  readonly workResourceIds?: readonly EconomyResourceId[];
}

function member(
  portraitId: PortraitId,
  homePortId: string,
  preferredShipId: string,
  job: CareerCastMember['job'],
  work?: Pick<CareerCastMember, 'workLocationId' | 'workResourceIds'>
): CareerCastMember {
  return {
    id: 'career-captain-' + portraitId,
    portraitId,
    ...PORTRAIT_DEFAULTS[portraitId],
    homePortId,
    preferredShipId,
    job,
    ...work,
  };
}

/** Stable story identities, independent of the player's editable captain name. */
export const CAREER_CAST: readonly CareerCastMember[] = [
  member(1, 'karth-industrial', 'patrol-60m-player-01', 'patrol'),
  member(2, 'cinder', 'patrol-60m-player-03', 'patrol'),
  member(3, 'niveus', 'miner-80m-player-02', 'miner', {
    workLocationId: 'greyrock-belt',
    workResourceIds: ['ferrite', 'silicite', 'carbon', 'sulfur'],
  }),
  member(4, 'verdant', 'freighter-120m-player-02', 'freighter'),
  member(5, 'varras-prime', 'salvage-100m-player-03', 'salvager', {
    workLocationId: 'kestrel-breaker',
    workResourceIds: ['machine-parts', 'ship-parts', 'steel'],
  }),
];

export function careerCastMember(id: string): CareerCastMember | undefined {
  return CAREER_CAST.find((entry) => entry.id === id);
}
