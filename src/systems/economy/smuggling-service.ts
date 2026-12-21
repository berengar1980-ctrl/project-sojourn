import { pirateGroupId, piratePortFaction as pirateBase } from '../../core/pirate-ports';
import type { PlayerEconomyState } from '../../core/economy-types';
import type { SectorNpcState } from '../../core/npc-types';
import { isIllegalResource } from '../../data/economy/economy-resources';
import { createSmugglingCargoService } from './smuggling-cargo-service';
import { createSmugglingCustomsService } from './smuggling-customs-service';

import {
  HIDDEN_CARGO_HOLD,
  changeRegionalPressure,
  piracyProtectionFee,
  piracyProtectionShare,
  regionalInspectionModifier,
  regionalPressure,
  type SmugglingState,
  type SmugglingService,
} from './smuggling-types';
export {
  HIDDEN_CARGO_HOLD,
  HIDDEN_HOLD_INTEL_COST,
  HIDDEN_HOLD_INTEL_DAY,
  PIRATE_PROTECTION_RATE,
} from './smuggling-types';
export type {
  PirateFaction,
  CustomsSource,
  CustomsAction,
  CustomsOutcome,
  HiddenCargoHold,
  CustomsInspection,
  SmugglingState,
  ContrabandDetection,
  SmugglingService,
} from './smuggling-types';

function createUnderworldContacts() {
  let reputation: Parameters<SmugglingService['bindReputation']>[0] | undefined;
  const underworldReputation = (locationId: string): number => {
    const faction = pirateBase(locationId);
    return faction ? (reputation?.score(faction) ?? 0) : 0;
  };
  const underworldAccess = (locationId: string): boolean => underworldReputation(locationId) > -25;
  const hiddenHoldPrice = (locationId: string): number =>
    Math.round(
      HIDDEN_CARGO_HOLD.cost * (1 - Math.max(0, underworldReputation(locationId)) * 0.002)
    );
  return {
    bindReputation(value: Parameters<SmugglingService['bindReputation']>[0]) {
      reputation = value;
    },
    underworldReputation,
    underworldAccess,
    hiddenHoldPrice,
    rewardSale(faction: string | null, gross: number) {
      if (faction && gross >= 10000 && (reputation?.score(faction) ?? 100) < 100) {
        reputation?.change(faction, 1);
      }
    },
  };
}

function regionalSmugglingActions(
  state: SmugglingState
): Pick<
  SmugglingService,
  | 'recordRegionalSale'
  | 'recordRegionalSeizure'
  | 'illegalPricePressure'
  | 'regionalInspectionPressure'
> {
  return {
    recordRegionalSale(locationId, resourceId, quantity) {
      if (isIllegalResource(resourceId)) {
        changeRegionalPressure(state, locationId, quantity, resourceId);
      }
    },
    recordRegionalSeizure(locationId, quantity) {
      changeRegionalPressure(state, locationId, quantity);
    },
    illegalPricePressure(locationId) {
      return regionalPressure(state, locationId).crime * 0.0025;
    },
    regionalInspectionPressure(locationId) {
      return regionalInspectionModifier(state, locationId);
    },
  };
}

export function createSmugglingService(
  player: PlayerEconomyState,
  sectorNpcs: readonly SectorNpcState[] = [],
  recordLoss: (resourceId: string, amount: number) => void = () => {}
): SmugglingService {
  const state: SmugglingState = {
    hiddenHoldIntel: false,
    hiddenHoldIntelContacted: false,
    holds: {},
    suspicion: 0,
    totalProtectionFees: 0,
    inspection: null,
  };
  const adjustSuspicion = (delta: number): void => {
    state.suspicion = Math.max(0, Math.min(100, state.suspicion + delta));
  };
  const contacts = createUnderworldContacts();
  const cargo = createSmugglingCargoService(
    player,
    state,
    contacts.hiddenHoldPrice,
    contacts.underworldAccess
  );
  const customs = createSmugglingCustomsService(
    player,
    state,
    cargo.hiddenCapacity,
    adjustSuspicion
  );
  return {
    state,
    ...contacts,
    ...cargo,
    ...customs,
    decaySuspicion() {
      adjustSuspicion(-0.35);
      for (const pressure of Object.values(state.locationPressure ?? {})) {
        pressure.crime *= 0.985;
        pressure.attention *= 0.972;
      }
    },
    ...regionalSmugglingActions(state),
    decide(action, shipId, normalCapacity, rng) {
      const before = Object.entries(player.cargo).map(([id, lot]) => [id, lot.qty] as const);
      const result = customs.decide(action, shipId, normalCapacity, rng);
      if (result?.outcome === 'seized') {
        for (const [id, amount] of before) {
          const lost = amount - (player.cargo[id]?.qty ?? 0);
          if (lost > 0) {
            recordLoss(id, lost);
            changeRegionalPressure(state, result.locationId, lost);
          }
        }
      }
      return result;
    },
    protect(faction, locationId) {
      if (pirateBase(locationId) !== faction || !contacts.underworldAccess(locationId))
        return false;
      state.protectionFaction = faction;
      return true;
    },
    protectionFee(resourceId, gross) {
      return state.protectionFaction && isIllegalResource(resourceId)
        ? piracyProtectionFee(gross)
        : 0;
    },
    recordSale(resourceId, gross, locationId, quantity) {
      const fee =
        state.protectionFaction && isIllegalResource(resourceId) ? piracyProtectionFee(gross) : 0;
      if (fee > 0) {
        player.credits -= fee;
        state.totalProtectionFees += fee;
        const fleet = sectorNpcs.filter(
          (npc) => npc.pirate && pirateGroupId(npc) === state.protectionFaction
        );
        fleet.forEach((npc, index) => {
          npc.credits += piracyProtectionShare(fee, fleet.length, index);
        });
      }
      if (isIllegalResource(resourceId)) {
        contacts.rewardSale(
          state.protectionFaction ?? (locationId ? pirateBase(locationId) : null),
          gross
        );
        adjustSuspicion(2);
        if (locationId && quantity) changeRegionalPressure(state, locationId, quantity, resourceId);
      }
      return fee;
    },
  };
}
