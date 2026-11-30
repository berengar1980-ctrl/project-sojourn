import { economyResourceById } from '../../data/economy/economy-resources';
import type { SectorNpcState } from '../../core/npc-types';
import type { EconomyMarketService } from '../economy/market-service';
import type { FreightFaction, FreightOffer } from './freight-contract-checkpoint';

interface OfferSources {
  readonly markets: EconomyMarketService;
  readonly npcs: readonly SectorNpcState[];
  readonly civilianPorts: ReadonlySet<string>;
  readonly pirateAvailable: (npc: SectorNpcState) => boolean;
}

const factions: readonly FreightFaction[] = ['veylan', 'mercator', 'independent'];
const legal = (id: string) => economyResourceById(id)?.legality === 'legal';

function destination(sources: OfferSources, sourceId: string, resourceId: string) {
  const markets = sources.markets.snapshot();
  return markets.find(
    (market) =>
      market.locationId !== sourceId &&
      sources.civilianPorts.has(market.locationId) &&
      market.needs.has(resourceId) &&
      market.entries[resourceId]
  );
}

function regularOffers(sources: OfferSources, day: number): FreightOffer[] {
  const result: FreightOffer[] = [];
  for (const market of sources.markets.snapshot()) {
    if (!sources.civilianPorts.has(market.locationId)) continue;
    const goods = Object.values(market.entries).filter(
      (entry) =>
        legal(entry.resourceId) &&
        entry.stock >= 8 &&
        destination(sources, market.locationId, entry.resourceId)
    );
    if (!goods.length) continue;
    const entry = goods[(day + result.length) % goods.length]!;
    const target = destination(sources, market.locationId, entry.resourceId)!;
    const tons = Math.min(24, Math.floor(entry.stock));
    result.push({
      id: 'freight-' + day + '-' + market.locationId,
      sourceId: market.locationId,
      targetId: target.locationId,
      resourceId: entry.resourceId,
      tons,
      reward: Math.max(100, Math.round(tons * entry.price * 0.3)),
      faction: factions[(Math.floor(day / 3) + result.length) % factions.length]!,
      kind: 'contract',
    });
  }
  return result;
}

function distressOffer(sources: OfferSources, day: number): FreightOffer | null {
  const candidates = sources.npcs.filter(
    (npc) =>
      npc.job === 'freighter' &&
      !npc.pirate &&
      !npc.travel &&
      !npc.combatMovement &&
      npc.hullHp > 0 &&
      sources.civilianPorts.has(npc.locationId)
  );
  for (const npc of candidates) {
    const resourceId = Object.keys(npc.cargo).find((id) => {
      const target = destination(sources, npc.locationId, id);
      return legal(id) && npc.cargo[id]! >= 4 && Boolean(target);
    });
    if (!resourceId) continue;
    const target = destination(sources, npc.locationId, resourceId)!;
    const tons = Math.min(16, Math.floor(npc.cargo[resourceId]!));
    return {
      id: 'freight-signal-' + day,
      sourceId: npc.locationId,
      targetId: target.locationId,
      resourceId,
      tons,
      reward: Math.max(200, Math.round(tons * target.entries[resourceId]!.price * 0.4)),
      faction: npc.tradeCharter ?? 'independent',
      kind: 'distress',
      npcId: npc.id,
    };
  }
  return null;
}

function trapOffer(sources: OfferSources, day: number): FreightOffer | null {
  const pirates = sources.npcs.filter(sources.pirateAvailable);
  for (const pirate of pirates) {
    const group = pirates.filter(
      (npc) => npc.locationId === pirate.locationId && npc.factionId === pirate.factionId
    );
    const markets = sources.markets.snapshot();
    const target = markets.find((market) => {
      const isPort = sources.civilianPorts.has(market.locationId);
      return isPort && market.locationId !== pirate.locationId;
    });
    if (group.length < 3 || !target) continue;
    const entry = Object.values(target.entries).find((candidate) => legal(candidate.resourceId));
    if (!entry) continue;
    return {
      id: 'freight-signal-' + day,
      sourceId: pirate.locationId,
      targetId: target.locationId,
      resourceId: entry.resourceId,
      tons: 12,
      reward: 400,
      faction: 'independent',
      kind: 'trap',
      pirateIds: group.slice(0, 4).map((npc) => npc.id),
    };
  }
  return null;
}

/** One rotating board plus one signal; traps require real, available pirates at the same site. */
export function generateFreightOffers(sources: OfferSources, day: number): FreightOffer[] {
  const result = regularOffers(sources, day);
  const trap = day % 4 === 3 ? trapOffer(sources, day) : null;
  const signal = trap ?? distressOffer(sources, day);
  if (signal) result.push(signal);
  return result;
}
