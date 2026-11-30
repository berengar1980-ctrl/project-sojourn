import { playerCargoFree } from '../../core/player-cargo';
import type { PlayerEconomyState } from '../../core/economy-types';
import { applyMarketPurchase, applyMarketSale } from '../../core/economy-quantity';
import type { SectorNpcState } from '../../core/npc-types';
import type { EconomyMarketService } from '../economy/market-service';
import { observePlayerSales, type PlayerTradeService } from '../economy/player-trade-service';
import type { FactionReputationService } from '../reputation/faction-reputation-service';
import {
  stageFreightCheckpoint,
  type FreightCheckpoint,
  type FreightFaction,
  type FreightOffer,
  type FreightOutcome,
} from './freight-contract-checkpoint';
import { generateFreightOffers } from './freight-contract-offers';

interface FreightOptions {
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
  readonly signal: boolean;
}

function publicOffer(offer: FreightOffer): FreightOfferView {
  const signal = offer.kind !== 'contract';
  return {
    id: offer.id,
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
      ? stageFreightCheckpoint(saved, options.trade.player)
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
    observePlayerSales(options.trade.player, (resourceId) => {
      const active = this.state.active;
      if (active?.resourceId === resourceId && this.missingCargo(active)) this.finish('stolen');
    });
  }

  refresh(day: number): void {
    this.reconcile();
    const boardDay = Math.floor(day / 3) * 3;
    if (boardDay <= this.state.day) return;
    this.state = {
      ...this.state,
      day: boardDay,
      offers: generateFreightOffers(this.options, boardDay),
      closed: [],
      trackedId: null,
    };
  }

  exportState(): FreightCheckpoint {
    this.reconcile();
    return structuredClone(this.state);
  }

  snapshot() {
    return {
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
      adjustReputation(this.options.reputation, active.faction, outcome === 'delivered' ? 5 : -10);
    }
    this.state = { ...this.state, active: null };
    this.close(active.id, outcome);
    const messages = {
      delivered: 'ABGELIEFERT',
      stolen: 'DIEBSTAHL',
      lost: 'VERLOREN',
      ambush: 'HINTERHALT',
    };
    this.options.notice('FRACHT > ' + messages[outcome]);
  }

  accept(id: string, locationId: string, capacity: number): boolean {
    this.reconcile();
    const offer = this.offer(id);
    if (
      !offer ||
      offer.kind === 'trap' ||
      this.state.active ||
      offer.sourceId !== locationId ||
      playerCargoFree(this.options.trade.player, capacity) < offer.tons
    )
      return false;
    if (!this.transferFromSource(offer, capacity)) return false;
    this.state = { ...this.state, active: { ...offer }, trackedId: null, lastOutcome: null };
    return true;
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

  deliver(locationId: string): boolean {
    this.reconcile();
    const offer = this.state.active;
    if (!offer || offer.targetId !== locationId) return false;
    const { trade, markets } = this.options;
    const entry = markets.getEntry(locationId, offer.resourceId);
    if (!entry || trade.player.credits > Number.MAX_SAFE_INTEGER - offer.reward) return false;
    if (!trade.removeCargo(offer.resourceId, offer.tons)) return false;
    applyMarketSale(entry, offer.tons);
    markets.recalculate(locationId, offer.resourceId);
    trade.grantCredits(offer.reward);
    this.finish('delivered');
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
