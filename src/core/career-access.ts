import type { ShipRole } from './ship-types';

export interface CareerAccessModel {
  readonly shipRole: ShipRole;
  readonly careerLevel?: number;
}

export const MAX_CAREER_LEVEL = 7;
export const ESCORT_SECONDS = 30;
export const ESCORT_RANGE = 350;

const requiredRanks: Readonly<Record<ShipRole, Readonly<Record<string, number>>>> = {
  allrounder: { freight: 2, claims: 1, 'salvage-orders': 2 },
  freighter: {
    expedition: 7,
    freight: 2,
    'freight-distress': 3,
    house: 4,
    intel: 5,
    supply: 6,
    blockades: 6,
  },
  mining: {
    'mining-expedition': 7,
    supply: 2,
    claims: 3,
    prospecting: 4,
    'deep-mining': 5,
    'claim-strategy': 6,
  },
  salvage: {
    'salvage-expedition': 7,
    supply: 2,
    claims: 2,
    'salvage-orders': 2,
    'salvage-distress': 4,
    'pod-recovery': 5,
    relics: 3,
    'emergency-salvage': 6,
  },
  patrol: {
    military: 7,
    patrol: 1,
    'pirate-hunt': 2,
    intervention: 3,
    customs: 4,
    bounty: 5,
    escort: 6,
  },
};

export function currentCareerLevel(m: CareerAccessModel): number {
  const level = m.careerLevel ?? 1;
  return Number.isInteger(level) && level >= 1 && level <= MAX_CAREER_LEVEL ? level : 1;
}

export function requiredCareerLevel(role: ShipRole, tab: string): number | null {
  if (tab === 'active' || tab === 'career') return 1;
  const ranks = requiredRanks[role];
  return Object.hasOwn(ranks, tab) ? (ranks[tab] ?? null) : null;
}

export function careerTabUnlocked(m: CareerAccessModel, tab: string): boolean {
  const required = requiredCareerLevel(m.shipRole, tab);
  return required !== null && currentCareerLevel(m) >= required;
}

export function freightOfferVisible(m: CareerAccessModel, signal: boolean): boolean {
  return careerTabUnlocked(m, signal ? 'freight-distress' : 'freight');
}

export function salvageOfferVisible(
  m: CareerAccessModel,
  event: {
    readonly type:
      'special-wreck' | 'distress-rescue' | 'pod-recovery' | 'relics' | 'emergency-salvage';
    readonly playerAccepted: boolean;
  }
): boolean {
  return (
    event.playerAccepted ||
    careerTabUnlocked(
      m,
      event.type === 'pod-recovery' || event.type === 'relics' || event.type === 'emergency-salvage'
        ? event.type
        : event.type === 'distress-rescue'
          ? 'salvage-distress'
          : 'salvage-orders'
    )
  );
}
