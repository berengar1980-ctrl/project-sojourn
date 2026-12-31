import type { WorldMap } from '../../core/world-types';
import { validExpedition } from './expedition-orders';
import { validFieldWork, type SupplyOrder } from './field-assignments';
import type { PlayerEconomyState } from '../../core/economy-types';
import type { EconomyMarketService } from '../economy/market-service';

export type FreightFaction = 'veylan' | 'mercator' | 'independent';
export type FreightOutcome = 'delivered' | 'stolen' | 'lost' | 'ambush' | 'late' | 'returned';

export interface FreightOffer {
  readonly id: string;
  readonly sourceId: string;
  readonly targetId: string;
  readonly resourceId: string;
  readonly tons: number;
  readonly reward: number;
  readonly faction: FreightFaction;
  readonly deadline?: number;
  readonly mandate?: boolean;
  readonly kind: 'contract' | 'distress' | 'trap';
  readonly npcId?: string;
  readonly pirateIds?: readonly string[];
}

export type { SupplyOrder } from './field-assignments';
export interface FreightCheckpoint {
  readonly supply?: SupplyOrder;
  readonly intel?: boolean;

  readonly version: 1;
  readonly day: number;
  readonly offers: readonly FreightOffer[];
  readonly active: FreightOffer | null;
  readonly closed: readonly string[];
  readonly trackedId: string | null;
  readonly lastOutcome: FreightOutcome | null;
}

function record(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}
function id(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= 160;
}
function positive(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
}
function ids(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(id) && new Set(value).size === value.length;
}
function validMandate(v: Record<string, unknown>) {
  return (
    v.mandate === undefined ||
    (v.mandate === true &&
      v.kind === 'contract' &&
      v.faction !== 'independent' &&
      v.deadline === undefined)
  );
}
function validOffer(value: unknown): value is FreightOffer {
  if (
    !record(value) ||
    !id(value.id) ||
    !id(value.sourceId) ||
    !id(value.targetId) ||
    value.sourceId === value.targetId ||
    !id(value.resourceId) ||
    !positive(value.tons) ||
    !positive(value.reward) ||
    !['veylan', 'mercator', 'independent'].includes(String(value.faction))
  )
    return false;
  if (!validMandate(value)) return false;
  if (value.deadline !== undefined && (!positive(value.deadline) || value.kind !== 'contract'))
    return false;
  if (value.kind === 'contract') return value.npcId === undefined && value.pirateIds === undefined;
  if (value.kind === 'distress') return id(value.npcId) && value.pirateIds === undefined;
  return value.kind === 'trap' && ids(value.pirateIds) && value.pirateIds.length >= 3;
}

function validBoard(value: Record<string, unknown>): boolean {
  return (
    value.version === 1 &&
    (value.intel === undefined || typeof value.intel === 'boolean') &&
    typeof value.day === 'number' &&
    Number.isSafeInteger(value.day) &&
    value.day >= -1 &&
    Array.isArray(value.offers) &&
    value.offers.length <= 100 &&
    value.offers.every(validOffer) &&
    new Set(value.offers.map((offer) => offer.id)).size === value.offers.length &&
    ids(value.closed) &&
    value.closed.length <= 100 &&
    (value.trackedId === null || id(value.trackedId)) &&
    [null, 'delivered', 'stolen', 'lost', 'ambush', 'late', 'returned'].includes(
      value.lastOutcome as FreightOutcome | null
    )
  );
}

function validActive(saved: FreightCheckpoint, player: PlayerEconomyState): boolean {
  const active = saved.active;
  return (
    active === null ||
    (validOffer(active) &&
      active.kind !== 'trap' &&
      !saved.closed.includes(active.id) &&
      (player.cargo[active.resourceId]?.qty ?? 0) >= active.tons)
  );
}

export function stageFreightCheckpoint(
  value: unknown,
  player: PlayerEconomyState,
  world?: WorldMap
): FreightCheckpoint {
  if (!record(value) || !validBoard(value)) {
    throw new Error('Invalid freight contract checkpoint');
  }
  const saved = value as unknown as FreightCheckpoint;
  if (
    saved.supply !== undefined &&
    (!validSupply(saved.supply, world) || saved.active || saved.closed.includes(saved.supply.id))
  )
    throw new Error('Invalid supply order');
  if (!validActive(saved, player)) {
    throw new Error('Invalid active freight contract or missing cargo');
  }
  if (
    saved.trackedId !== null &&
    !saved.offers.some((offer) => offer.id === saved.trackedId && offer.kind !== 'contract')
  ) {
    throw new Error('Invalid tracked freight signal');
  }
  return structuredClone(saved);
}

function validSupply(s: SupplyOrder, world?: WorldMap): boolean {
  return (
    record(s) &&
    id(s.id) &&
    id(s.targetId) &&
    id(s.resourceId) &&
    (s.role === 'mining' || s.role === 'salvage' || s.role === 'freighter') &&
    validFieldWork(s, world) &&
    validExpedition(s, world) &&
    positive(s.tons) &&
    positive(s.reward) &&
    positive(s.deadline) &&
    Number.isSafeInteger(s.collected) &&
    s.collected >= 0 &&
    s.collected <= s.tons
  );
}
export function validateFreightReferences(
  saved: FreightCheckpoint,
  markets: EconomyMarketService,
  locations: ReadonlySet<string>
): void {
  const s = saved.supply;
  validateExpeditionSites(s, markets, locations);
  if (
    s &&
    !s.trail &&
    (!locations.has(s.targetId) ||
      (s.work
        ? !locations.has(s.work.fieldId) || !markets.getMarket(s.targetId)
        : !markets.getEntry(s.targetId, s.resourceId) ||
          !markets.getMarket(s.targetId)?.needs.has(s.resourceId)))
  )
    throw new Error('Unknown supply market');
  for (const offer of [...saved.offers, ...(saved.active ? [saved.active] : [])]) {
    if (
      !locations.has(offer.sourceId) ||
      !locations.has(offer.targetId) ||
      !markets.getEntry(offer.targetId, offer.resourceId) ||
      (offer.kind === 'contract' && !markets.getEntry(offer.sourceId, offer.resourceId))
    ) {
      throw new Error('Unknown freight contract location or commodity');
    }
  }
}

function validateExpeditionSites(
  s: SupplyOrder | undefined,
  markets: EconomyMarketService,
  locations: ReadonlySet<string>
) {
  const next = s?.chain?.next;
  if (
    next &&
    (!locations.has(next.targetId) ||
      !markets.getEntry(next.targetId, next.resourceId) ||
      !markets.getMarket(next.targetId)?.needs.has(next.resourceId))
  )
    throw new Error('Unknown second expedition market');
  if (
    s?.trail &&
    (!locations.has(s.trail.first) ||
      !locations.has(s.trail.second) ||
      !locations.has(s.targetId) ||
      !markets.getMarket(s.targetId))
  )
    throw new Error('Unknown expedition site');
}
