import { economyResourceById } from '../../data/economy/economy-resources';
import type { SectorNpcState } from '../../core/npc-types';
import type { EconomyMarketService } from '../economy/market-service';
import type { FreightFaction, FreightOffer, SupplyOrder } from './freight-contract-checkpoint';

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
  return markets
    .filter(
      (market) =>
        market.locationId !== sourceId &&
        sources.civilianPorts.has(market.locationId) &&
        market.needs.has(resourceId) &&
        market.entries[resourceId]
    )
    .sort((a, b) => b.entries[resourceId]!.price - a.entries[resourceId]!.price)[0];
}

const wreckGoods = new Set([
  'steel',
  'composite-plate',
  'machine-parts',
  'electronics',
  'ship-parts',
  'industrial-ceramics',
  'reactor-parts',
  'processor-modules',
]);
export function supplyOffers(
  sources: OfferSources,
  day: number,
  role: SupplyOrder['role']
): SupplyOrder[] {
  const result: SupplyOrder[] = [];
  const markets = sources.markets.snapshot();
  for (const market of markets) {
    if (!sources.civilianPorts.has(market.locationId)) continue;
    const goods = [...market.needs].filter(
      (id) =>
        market.entries[id] &&
        (role === 'freighter'
          ? legal(id) &&
            markets.some(
              (other) =>
                other.locationId !== market.locationId &&
                sources.civilianPorts.has(other.locationId) &&
                (other.entries[id]?.stock ?? 0) >= 8
            )
          : role === 'mining'
            ? economyResourceById(id)?.categoryId === 'raw'
            : wreckGoods.has(id))
    );
    if (!goods.length) continue;
    const offset = Math.floor(day / 3) + result.length;
    const unused = goods.filter((id) => !result.some((o) => o.resourceId === id));
    const pool = unused.length ? unused : goods;
    const resourceId = pool[offset % pool.length]!;
    const base = economyResourceById(resourceId)!.basePrice;
    const scale = [0.6, 1, 1.6][offset % 3]!;
    const tons =
      role === 'freighter'
        ? 8
        : role === 'mining'
          ? Math.max(4, Math.min(90, Math.ceil((scale * 4800) / base)))
          : Math.max(4, Math.min(40, Math.ceil((scale * 3800) / base)));
    result.push({
      id: ['supply', day, role, market.locationId, resourceId].join('-'),
      targetId: market.locationId,
      role,
      resourceId,
      tons,
      collected: 0,
      reward: Math.ceil(market.entries[resourceId]!.price * tons * 1.35),
      deadline: day + 12,
    });
  }
  return result;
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
    const tons = Math.min(450, Math.max(8, Math.floor(entry.stock * 0.4)));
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
      npc.hullHp < npc.hullMaxHp * 0.75 &&
      npc.retiredUntilDay === undefined &&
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
  for (const [index, offer] of result.slice().entries()) {
    if (index % 3 !== Math.floor(day / 3) % 3) continue;
    const tons = Math.min(offer.tons, 80);
    result.push({
      ...offer,
      id: offer.id + '-express',
      tons,
      deadline: day + 5,
      reward: Math.ceil((offer.reward * 1.8 * tons) / offer.tons),
    });
  }
  const trap = day % 4 === 3 ? trapOffer(sources, day) : null;
  const signal = trap ?? distressOffer(sources, day);
  if (signal) result.push(signal);
  return result;
}
