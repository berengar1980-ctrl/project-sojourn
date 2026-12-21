import { pirateGroupId, piratePortFaction as pirateBase } from '../../core/pirate-ports';
import type { PlayerEconomyState } from '../../core/economy-types';
import type { SectorNpcState } from '../../core/npc-types';
import { isIllegalResource } from '../../data/economy/economy-resources';
import { createSmugglingCargoService } from './smuggling-cargo-service';
import { createSmugglingCustomsService } from './smuggling-customs-service';

import {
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
  const cargo = createSmugglingCargoService(player, state);
  const customs = createSmugglingCustomsService(
    player,
    state,
    cargo.hiddenCapacity,
    adjustSuspicion
  );
  return {
    state,
    ...cargo,
    ...customs,
    decaySuspicion() {
      adjustSuspicion(-0.35);
      for (const pressure of Object.values(state.locationPressure ?? {})) {
        pressure.crime *= 0.985;
        pressure.attention *= 0.972;
      }
    },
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
      if (pirateBase(locationId) !== faction) return false;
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
        adjustSuspicion(2);
        if (locationId && quantity) changeRegionalPressure(state, locationId, quantity, resourceId);
      }
      return fee;
    },
  };
}
