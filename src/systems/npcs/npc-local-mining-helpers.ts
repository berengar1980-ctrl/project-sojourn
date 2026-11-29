import type { SectorNpcState } from '../../core/npc-types';
import { miningYieldMultiplier, miningWorkTimeMultiplier } from '../crew/crew-skill-effects';
import {
  miningResourceYieldAmount,
  miningWorkCycleSeconds,
} from '../local-space/mining-operation-progress';
import { getShipDefinition, resolveShipRuntimeSetup } from '../ships';
import { ensureNpcInstalledComponents } from './npc-upgrade-service';

export const FALLBACK_NPC_MINING_CYCLE_SECONDS = 1.15;
export const FALLBACK_NPC_MINING_AMOUNT = 4;

export function miningWorkerCrewSkill(npc: SectorNpcState): number {
  return Math.min(90, 32 + npc.successfulRuns * 2);
}

export function miningWorkerCycleSeconds(npc: SectorNpcState): number {
  const ship = getShipDefinition(npc.shipId);
  if (!ship) return FALLBACK_NPC_MINING_CYCLE_SECONDS;
  const setup = resolveShipRuntimeSetup(ship, {
    installed: ensureNpcInstalledComponents(npc),
  });
  return miningWorkCycleSeconds(
    setup.mining.cycleSeconds,
    miningWorkTimeMultiplier(miningWorkerCrewSkill(npc))
  );
}

export function miningWorkerYieldAmount(npc: SectorNpcState): number {
  const ship = getShipDefinition(npc.shipId);
  if (!ship) return FALLBACK_NPC_MINING_AMOUNT;
  const setup = resolveShipRuntimeSetup(ship, {
    installed: ensureNpcInstalledComponents(npc),
  });
  return miningResourceYieldAmount(
    6,
    setup.mining.yieldMultiplier * miningYieldMultiplier(miningWorkerCrewSkill(npc))
  );
}
