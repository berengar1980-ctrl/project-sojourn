import { clamp } from '../../core/numeric-geometry';
import type { EconomyResourceId } from '../../core/economy-types';

export const HIDDEN_CARGO_HOLD = {
  id: 'concealed_cargo_hold',
  name: 'Verdeckter Frachtraum',
  capacity: 24,
  normalCargoPenalty: 12,
  concealment: 0.68,
  cost: 750000,
} as const;
export const HIDDEN_HOLD_INTEL_COST = 300000;
export const HIDDEN_HOLD_INTEL_DAY = 21;
export const PIRATE_PROTECTION_RATE = 0.05;
export function piracyProtectionFee(gross: number): number {
  return Number.isFinite(gross) ? Math.max(0, Math.round(gross * PIRATE_PROTECTION_RATE)) : 0;
}

export function piracyProtectionShare(fee: number, fleetSize: number, index: number): number {
  if (fleetSize <= 0) return 0;
  const payout = Math.round(fee * 0.65);
  return Math.floor(payout / fleetSize) + (index < payout % fleetSize ? 1 : 0);
}

export type PirateFaction = 'pirates' | 'pirates2';
export type CustomsSource = 'harbor' | 'patrol';
/** Shared anomaly roll; a clear manifest can still be selected for inspection. */
export function customsInspectionChance(
  source: CustomsSource,
  strength: number,
  suspicion: number,
  exposure: number | null
): number {
  const attention = clamp(suspicion, 0, 100);
  if (exposure === null) {
    return clamp(0.03 * (0.65 + strength * 0.45) + attention * 0.00035, 0.008, 0.14);
  }
  const signal = 0.55 + 0.45 * clamp(exposure, 0.1, 1);
  return source === 'harbor'
    ? clamp((0.05 + strength * 0.38 + attention * 0.0035) * signal, 0.03, 0.8)
    : clamp((0.07 + strength * 0.3 + attention * 0.003) * signal, 0.05, 0.68);
}

export type CustomsAction = 'papers' | 'bribe' | 'comply' | 'flee' | 'fight' | 'ack';
export type CustomsOutcome = 'papers' | 'bribe' | 'clear' | 'seized' | 'escaped' | 'resisted';

export interface HiddenCargoHold {
  readonly shipId: string;
  readonly installedAt: string;
}
export interface CustomsInspection {
  readonly source: CustomsSource;
  readonly locationId: string;
  readonly patrolId?: string;
  readonly strength: number;
  stage: 'request' | 'result';
  papersTried: boolean;
  bribeTried: boolean;
  outcome?: CustomsOutcome;
  summary?: string;
}
export interface SmugglingState {
  hiddenHoldIntel: boolean;
  hiddenHoldIntelContacted: boolean;
  hiddenHoldIntelDeferred?: boolean;
  holds: Record<string, HiddenCargoHold>;
  suspicion: number;
  protectionFaction?: PirateFaction;
  totalProtectionFees: number;
  inspection: CustomsInspection | null;
}
export interface ContrabandDetection {
  readonly id: EconomyResourceId;
  readonly visibleQty: number;
  readonly hiddenQty: number;
  readonly qty: number;
}
export interface SmugglingService {
  readonly state: SmugglingState;
  activateShip(shipId: string): void;
  hiddenCapacity(shipId: string): number;
  normalPenalty(shipId: string): number;
  hiddenUsed(): number;
  hiddenFree(shipId: string): number;
  learnIntel(day: number): boolean;
  deferIntel(day: number): boolean;
  decaySuspicion(): void;
  install(shipId: string, locationId: string, normalCapacity: number): boolean;
  conceal(resourceId: string, qty: number, shipId: string): number;
  reveal(resourceId: string, qty: number, shipId: string, normalCapacity: number): number;
  protect(faction: PirateFaction, locationId: string): boolean;
  protectionFee(resourceId: string, gross: number): number;
  recordSale(resourceId: string, gross: number): number;
  inspectionChance(
    source: CustomsSource,
    security: 'low' | 'medium' | 'high',
    shipId: string
  ): number;
  startInspection(
    source: CustomsSource,
    locationId: string,
    strength: number,
    patrolId?: string
  ): boolean;
  decide(
    action: CustomsAction,
    shipId: string,
    normalCapacity: number,
    rng?: () => number
  ): CustomsInspection | null;
  scan(strength: number, shipId: string, rng?: () => number): readonly ContrabandDetection[];
  bribeQuote(normalCapacity: number): number;
}
