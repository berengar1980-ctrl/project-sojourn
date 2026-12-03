import type { ShipRole } from './ship-types';

export interface CareerAccessModel {
  readonly shipRole: ShipRole;
  readonly careerLevel?: number;
}

const requiredRanks: Readonly<Record<ShipRole, Readonly<Record<string, number>>>> = {
  freighter: { freight: 2, 'freight-distress': 3, blockades: 6 },
  mining: { claims: 3 },
  salvage: { claims: 2, 'salvage-orders': 2, 'salvage-distress': 4 },
  patrol: { patrol: 1, bounty: 2 },
};

export function currentCareerLevel(m: CareerAccessModel): number {
  const level = m.careerLevel ?? 1;
  return Number.isInteger(level) && level >= 1 && level <= 7 ? level : 1;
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
  event: { readonly type: 'special-wreck' | 'distress-rescue'; readonly playerAccepted: boolean }
): boolean {
  return (
    event.playerAccepted ||
    careerTabUnlocked(m, event.type === 'distress-rescue' ? 'salvage-distress' : 'salvage-orders')
  );
}
