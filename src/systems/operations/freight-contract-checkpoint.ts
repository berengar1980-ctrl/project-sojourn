import type { PlayerEconomyState } from '../../core/economy-types';
import type { EconomyMarketService } from '../economy/market-service';

export type FreightFaction = 'veylan' | 'mercator' | 'independent';
export type FreightOutcome = 'delivered' | 'stolen' | 'lost' | 'ambush';

export interface FreightOffer {
  readonly id: string;
  readonly sourceId: string;
  readonly targetId: string;
  readonly resourceId: string;
  readonly tons: number;
  readonly reward: number;
  readonly faction: FreightFaction;
  readonly kind: 'contract' | 'distress' | 'trap';
  readonly npcId?: string;
  readonly pirateIds?: readonly string[];
}

export interface FreightCheckpoint {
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
  if (value.kind === 'contract') return value.npcId === undefined && value.pirateIds === undefined;
  if (value.kind === 'distress') return id(value.npcId) && value.pirateIds === undefined;
  return value.kind === 'trap' && ids(value.pirateIds) && value.pirateIds.length >= 3;
}

function validBoard(value: Record<string, unknown>): boolean {
  return (
    value.version === 1 &&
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
    [null, 'delivered', 'stolen', 'lost', 'ambush'].includes(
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
  player: PlayerEconomyState
): FreightCheckpoint {
  if (!record(value) || !validBoard(value)) {
    throw new Error('Invalid freight contract checkpoint');
  }
  const saved = value as unknown as FreightCheckpoint;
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

export function validateFreightReferences(
  saved: FreightCheckpoint,
  markets: EconomyMarketService,
  locations: ReadonlySet<string>
): void {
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
