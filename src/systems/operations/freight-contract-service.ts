import type { WorldMap } from '../../core/world-types';
import { expeditionOffer, recordExpedition, type SalvageEvidence } from './expedition-orders';
import { fieldOffers, recordFieldWork, type FieldEvidence } from './field-assignments';
import { careerTabUnlocked } from '../../core/career-access';
import { observeFieldCollections } from '../economy/player-resource-transfer';
import type { SupplyOrder } from './freight-contract-checkpoint';
import { playerCargoFree } from '../../core/player-cargo';
import type { PlayerEconomyState } from '../../core/economy-types';
import { applyMarketPurchase, applyMarketSale } from '../../core/economy-quantity';
import type { SectorNpcState } from '../../core/npc-types';
import type { EconomyMarketService } from '../economy/market-service';
import {
  playerSaleUnitPrice,
  observePlayerSales,
  type PlayerTradeService,
} from '../economy/player-trade-service';
import type { FactionReputationService } from '../reputation/faction-reputation-service';
import {
  stageFreightCheckpoint,
  type FreightCheckpoint,
  type FreightFaction,
  type FreightOffer,
  type FreightOutcome,
} from './freight-contract-checkpoint';
import { generateFreightOffers, supplyOffers } from './freight-contract-offers';

interface FreightOptions {
  readonly world?: WorldMap;
  readonly markets: EconomyMarketService;
  readonly trade: PlayerTradeService;
  readonly reputation: FactionReputationService;
  readonly npcs: readonly SectorNpcState[];
  readonly civilianPorts: ReadonlySet<string>;
  readonly pirateAvailable: (npc: SectorNpcState) => boolean;
  readonly notice: (message: string) => void;
}

export interface FreightOfferView {
  readonly id: string;
  readonly sourceId: string;
  readonly targetId: string | null;
  readonly resourceId: string | null;
  readonly tons: number | null;
  readonly reward: number | null;
  readonly faction: FreightFaction | null;
  readonly deadline?: number;
  readonly signal: boolean;
}

function publicOffer(offer: FreightOffer): FreightOfferView {
  const signal = offer.kind !== 'contract';
  return {
    id: offer.id,
    ...(offer.deadline && { deadline: offer.deadline }),
    sourceId: offer.sourceId,
    targetId: signal ? null : offer.targetId,
    resourceId: signal ? null : offer.resourceId,
    tons: signal ? null : offer.tons,
    reward: signal ? null : offer.reward,
    faction: signal ? null : offer.faction,
    signal,
  };
}

function changeBoundedReputation(
  reputation: FactionReputationService,
  id: string,
  delta: number
): void {
  const current = reputation.score(id);
  if (current === null) return;
  const actual = Math.max(-100, Math.min(100, current + delta)) - current;
  if (actual) reputation.change(id, actual);
}

function adjustReputation(
  reputation: FactionReputationService,
  faction: FreightFaction,
  delta: number
): void {
  if (faction === 'independent') return;
  const rival = faction === 'veylan' ? 'mercator' : 'veylan';
  changeBoundedReputation(reputation, faction, delta);
  changeBoundedReputation(reputation, rival, -delta);
}

function distressCargoAvailable(npc: SectorNpcState, offer: FreightOffer): boolean {
  return (
    !npc.travel &&
    !npc.combatMovement &&
    npc.hullHp > 0 &&
    npc.locationId === offer.sourceId &&
    (npc.cargo[offer.resourceId] ?? 0) >= offer.tons
  );
}

const services = new WeakMap<PlayerEconomyState, FreightContractService>();

export function freightServiceFor(player: PlayerEconomyState): FreightContractService | undefined {
  return services.get(player);
}

export function freightManagedNpc(player: PlayerEconomyState, npcId: string): boolean {
  return freightServiceFor(player)?.managesNpc(npcId) ?? false;
}

/** Contract cargo is a tag on real player cargo, never a second resource stock. */
export class FreightContractService {
  private state: FreightCheckpoint;

  constructor(
    private readonly options: FreightOptions,
    saved?: FreightCheckpoint
  ) {
    this.state = saved
      ? stageFreightCheckpoint(saved, options.trade.player, options.world)
      : {
          version: 1,
          day: -1,
          offers: [],
          active: null,
          closed: [],
          trackedId: null,
          lastOutcome: null,
        };
    services.set(options.trade.player, this);
    observeFieldCollections(options.trade.player, (role, id, amount) => {
      const s = this.state.supply;
      if (s && !s.work && !s.trail && s.role === role && s.resourceId === id)
        this.state = {
          ...this.state,
          supply: { ...s, collected: Math.min(s.tons, s.collected + amount) },
        };
    });
    observePlayerSales(options.trade.player, (resourceId) => {
      const active = this.state.active;
      if (active?.resourceId === resourceId && this.missingCargo(active)) this.finish('stolen');
    });
  }

  refresh(day: number): void {
    this.reconcile();
    if (this.state.supply && day > this.state.supply.deadline) this.endSupply('Frist abgelaufen');
    const boardDay = Math.floor(day / 3) * 3;
    if (boardDay <= this.state.day) return;
    this.state = {
      ...this.state,
      day: boardDay,
      intel: false,
      offers: generateFreightOffers(this.options, boardDay),
      closed: [],
      trackedId: null,
    };
  }

  recordField(evidence: FieldEvidence | SalvageEvidence) {
    const s = this.state.supply;
    if (!s) return;
    const supply = s.trail
      ? recordExpedition(s, evidence)
      : 'rock' in evidence
        ? recordFieldWork(s, evidence)
        : s;
    if (supply === s) return;
    this.state = { ...this.state, supply };
    this.options.notice(
      'FELDAUFTRAG > ' +
        supply.collected +
        ' / ' +
        supply.tons +
        (supply.collected === supply.tons ? ' · Bericht am Zielhafen abgeben' : '')
    );
  }
  supplyBoard(role: string, careerLevel = 1) {
    const s = this.state.supply;
    const available = !s && !this.state.active && this.state.day >= 0;
    const offers =
      available &&
      (role === 'mining' || role === 'salvage' || (role === 'freighter' && careerLevel >= 6))
        ? supplyOffers(this.options, this.state.day, role).filter((o) => this.isOpen(o.id))
        : [];
    const port = [...this.options.civilianPorts][0];
    if (port && role === 'mining' && available)
      offers.unshift(
        ...fieldOffers(this.state.day, port, this.options.world).filter(
          (o) =>
            this.isOpen(o.id) && careerTabUnlocked({ shipRole: role, careerLevel }, o.work!.kind)
        )
      );
    if (port && available) {
      const expedition = expeditionOffer(
        role,
        careerLevel,
        this.state.day,
        port,
        offers,
        this.options.world
      );
      if (expedition && this.isOpen(expedition.id)) offers.unshift(expedition);
    }
    return {
      offers,
      active: s ? { ...s, aboard: this.options.trade.player.cargo[s.resourceId]?.qty ?? 0 } : null,
    };
  }
  acceptSupply(role: string, id: string, reward: number, careerLevel = 1): boolean {
    const supply = this.supplyBoard(role, careerLevel).offers.find(
      (o) => o.id === id && o.reward === reward
    );
    if (!supply) return false;
    this.state = { ...this.state, supply };
    return true;
  }
  private endSupply(reason: string): boolean {
    const s = this.state.supply;
    if (!s) return false;
    const next = { ...this.state, closed: [...this.state.closed, s.id] };
    delete next.supply;
    this.state = next;
    this.options.notice('BESCHAFFUNG > ' + reason);
    return true;
  }
  cancelSupply(id: string): boolean {
    return this.state.supply?.id === id && this.endSupply('Abgebrochen');
  }
  deliverSupply(role: string, id: string, locationId: string): boolean {
    const s = this.state.supply;
    if (
      !s ||
      s.id !== id ||
      role !== s.role ||
      locationId !== s.targetId ||
      (role !== 'freighter' && s.collected < s.tons)
    )
      return false;
    if (s.work || s.trail ? !this.options.trade.grantCredits(s.reward) : !this.settleDelivery(s))
      return false;
    if (s.chain?.leg === 1) {
      this.state = { ...this.state, supply: { ...s, ...s.chain.next, chain: { leg: 2 } } };
      this.options.notice(
        'EXPEDITION > Erste Lieferung · ' + s.reward + ' CR · Zweites Ziel im Auftrag'
      );
      return true;
    }
    return this.endSupply('Abgeliefert · ' + s.reward + ' CR');
  }
  exportState(): FreightCheckpoint {
    this.reconcile();
    return structuredClone(this.state);
  }

  buyIntel() {
    if (this.state.intel || this.state.day < 0 || !this.options.trade.takeCredits(200))
      return false;
    this.state = { ...this.state, intel: true };
    return true;
  }
  private report() {
    if (!this.state.intel) return null;
    const markets = this.options.markets
      .snapshot()
      .filter((m) => this.options.civilianPorts.has(m.locationId));
    const offers = supplyOffers(this.options, this.state.day, 'freighter').filter((o) =>
      this.isOpen(o.id)
    );
    const active = this.state.supply;
    const targets = active?.role === 'freighter' ? [active] : offers;
    const routes = targets.flatMap((o) =>
      markets
        .filter(
          (m) => m.locationId !== o.targetId && (m.entries[o.resourceId]?.stock ?? 0) >= o.tons
        )
        .map((m) => ({
          from: m.locationId,
          to: o.targetId,
          resourceId: o.resourceId,
          tons: o.tons,
          tradeMargin:
            (playerSaleUnitPrice(
              this.options.markets.getEntry(o.targetId, o.resourceId)?.price ?? 0
            ) -
              m.entries[o.resourceId]!.price) *
            o.tons,
          margin: o.reward - m.entries[o.resourceId]!.price * o.tons,
        }))
    );
    const signal = this.state.offers.find((o) => o.kind !== 'contract' && this.isOpen(o.id));
    return {
      until: this.state.day + 2,
      trade: [...routes].sort((a, b) => b.tradeMargin - a.tradeMargin)[0] ?? null,
      route: routes.sort((a, b) => b.margin - a.margin)[0] ?? null,
      signal: signal?.kind ?? null,
    };
  }
  snapshot(withIntel = false) {
    return {
      intel: withIntel ? this.report() : null,
      active: this.state.active ? { ...this.state.active } : null,
      offers: this.state.offers.filter((offer) => this.isOpen(offer.id)).map(publicOffer),
      trackedId: this.state.trackedId,
      lastOutcome: this.state.lastOutcome,
      reputation: {
        veylan: this.options.reputation.score('veylan') ?? 0,
        mercator: this.options.reputation.score('mercator') ?? 0,
      },
    };
  }

  private isOpen(id: string): boolean {
    return !this.state.closed.includes(id) && id !== this.state.active?.id;
  }

  managesNpc(npcId: string): boolean {
    return this.state.offers.some((offer) => {
      const assigned = offer.npcId === npcId || offer.pirateIds?.includes(npcId);
      return this.isOpen(offer.id) && Boolean(assigned);
    });
  }

  trackedSignalId(): string | null {
    return this.state.trackedId;
  }

  trapAt(locationId: string): FreightOffer | null {
    const trap = this.state.offers.find((offer) => {
      return offer.kind === 'trap' && offer.sourceId === locationId && this.isOpen(offer.id);
    });
    return trap ?? null;
  }

  offer(id: string): FreightOffer | null {
    if (!this.isOpen(id)) return null;
    return this.state.offers.find((offer) => offer.id === id) ?? null;
  }

  track(id: string): boolean {
    const offer = this.offer(id);
    if (!offer || offer.kind === 'contract') return false;
    this.state = { ...this.state, trackedId: id };
    return true;
  }

  private missingCargo(offer: FreightOffer): boolean {
    return (this.options.trade.player.cargo[offer.resourceId]?.qty ?? 0) < offer.tons;
  }

  reconcile(): void {
    if (this.state.active && this.missingCargo(this.state.active)) this.finish('lost');
  }

  private close(id: string, outcome: FreightOutcome): void {
    this.state = {
      ...this.state,
      closed: [...new Set([...this.state.closed, id])],
      trackedId: this.state.trackedId === id ? null : this.state.trackedId,
      lastOutcome: outcome,
    };
  }

  private finish(outcome: FreightOutcome): void {
    const active = this.state.active;
    if (!active) return;
    if (outcome === 'delivered' || outcome === 'stolen') {
      adjustReputation(
        this.options.reputation,
        active.faction,
        (outcome === 'delivered' ? 5 : -10) * (active.mandate ? 2 : 1)
      );
    }
    this.state = { ...this.state, active: null };
    this.close(active.id, outcome);
    const messages = {
      late: 'VERSPÄTET · HALBE PRÄMIE',
      returned: 'ZURÜCKGEGEBEN',
      delivered: 'ABGELIEFERT',
      stolen: 'DIEBSTAHL',
      lost: 'VERLOREN',
      ambush: 'HINTERHALT',
    };
    this.options.notice('FRACHT > ' + messages[outcome]);
  }

  accept(id: string, locationId: string, capacity: number, mandate = false): boolean {
    this.reconcile();
    const offer = this.offer(id);
    if (
      !offer ||
      offer.kind === 'trap' ||
      this.state.active ||
      this.state.supply ||
      offer.sourceId !== locationId ||
      playerCargoFree(this.options.trade.player, capacity) < offer.tons
    )
      return false;
    const active = mandate ? this.houseOffer(offer) : offer;
    if (!active || !this.transferFromSource(active, capacity)) return false;
    this.state = { ...this.state, active: { ...active }, trackedId: null, lastOutcome: null };
    return true;
  }

  private houseOffer(offer: FreightOffer): FreightOffer | null {
    if (offer.kind !== 'contract' || offer.deadline || offer.faction === 'independent') return null;
    const score = this.options.reputation.score(offer.faction) ?? 0;
    if (score < 0) return null;
    return {
      ...offer,
      mandate: true,
      reward: Math.ceil(offer.reward * (1.2 + Math.min(score, 100) / 500)),
    };
  }
  private transferFromSource(offer: FreightOffer, capacity: number): boolean {
    const { markets, trade, npcs } = this.options;
    const locationId = offer.sourceId;
    if (offer.kind === 'distress') {
      const npc = npcs.find((candidate) => candidate.id === offer.npcId);
      if (!npc || !distressCargoAvailable(npc, offer)) return false;
      const received = trade.receiveCargo(offer.resourceId, offer.tons, capacity, locationId);
      if (received !== offer.tons) return false;
      npc.cargo[offer.resourceId]! -= offer.tons;
      return true;
    }
    const entry = markets.getEntry(locationId, offer.resourceId);
    if (!entry || entry.stock < offer.tons) return false;
    const received = trade.receiveCargo(offer.resourceId, offer.tons, capacity, locationId);
    if (received !== offer.tons) return false;
    applyMarketPurchase(entry, offer.tons);
    markets.recalculate(locationId, offer.resourceId);
    return true;
  }

  returnFreight(locationId: string): boolean {
    this.reconcile();
    const active = this.state.active;
    if (!active || active.kind !== 'contract' || active.sourceId !== locationId) return false;
    if (!this.settleDelivery({ ...active, targetId: locationId, reward: 0 })) return false;
    if (active.mandate) adjustReputation(this.options.reputation, active.faction, -5);
    this.finish('returned');
    return true;
  }
  deliver(locationId: string, day = this.state.day): boolean {
    this.reconcile();
    const offer = this.state.active;
    if (!offer || offer.targetId !== locationId) return false;
    const late = offer.deadline !== undefined && day > offer.deadline;
    if (!this.settleDelivery(late ? { ...offer, reward: Math.floor(offer.reward / 2) } : offer))
      return false;
    this.finish(late ? 'late' : 'delivered');
    return true;
  }
  private settleDelivery(offer: FreightOffer | SupplyOrder): boolean {
    const locationId = offer.targetId;
    const { trade, markets } = this.options;
    const entry = markets.getEntry(locationId, offer.resourceId);
    if (!entry || trade.player.credits > Number.MAX_SAFE_INTEGER - offer.reward) return false;
    if (!trade.removeCargo(offer.resourceId, offer.tons)) return false;
    applyMarketSale(entry, offer.tons);
    markets.recalculate(locationId, offer.resourceId);
    if (offer.reward) trade.grantCredits(offer.reward);
    return true;
  }

  resolveAmbush(
    id: string,
    locationId: string,
    engage: (ids: readonly string[]) => boolean
  ): boolean {
    const offer = this.offer(id);
    if (offer?.kind !== 'trap' || offer.sourceId !== locationId) return false;
    const pirates = this.options.npcs.filter(
      (npc) =>
        offer.pirateIds?.includes(npc.id) &&
        npc.locationId === locationId &&
        this.options.pirateAvailable(npc)
    );
    if (pirates.length < 3) {
      this.close(id, 'lost');
      this.options.notice('FRACHTNOTRUF > SIGNAL ERLOSCHEN');
      return true;
    }
    if (!engage(pirates.map((npc) => npc.id))) return false;
    this.close(id, 'ambush');
    this.options.notice('FRACHTNOTRUF > HINTERHALT · FLIEHEN!');
    return true;
  }
}
