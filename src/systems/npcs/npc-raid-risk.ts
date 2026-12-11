import type { SectorNpcState } from '../../core/npc-types';
import { isSecurityDrone } from '../../core/security-drone';
import { pirateGroupId } from '../../core/pirate-ports';
import { npcAvailableForCombat, protectedFromPirate } from './npc-combat-ai';

export interface RaidTarget {
  readonly strength: number;
  readonly cargoValue: number;
  readonly rival?: boolean;
}

/** Cheap read-only estimate; it never creates combat actors or changes equipment. */
export function raidCombatStrength(npc: SectorNpcState): number {
  const weapons = npc.installedComponents?.weapon?.length;
  const firepower = weapons ?? (npc.pirate || npc.job === 'patrol' ? 2 : 1);
  return Math.max(0, npc.hullHp) * (0.65 + 0.35 * firepower);
}

export function availableRaidDefender(pirate: SectorNpcState, npc: SectorNpcState): boolean {
  return (
    npc.id !== pirate.id &&
    npc.locationId === pirate.locationId &&
    isSecurityDrone(npc.id) &&
    !npc.travel &&
    npcAvailableForCombat(npc)
  );
}

export function raidTargetScore(
  pirate: SectorNpcState,
  target: RaidTarget,
  securityStrength: number
): number {
  if (!npcAvailableForCombat(pirate)) return 0;
  const own = raidCombatStrength(pirate);
  const advantage = own / Math.max(1, target.strength + securityStrength);
  const riskTolerance = Math.max(0, Math.min(1, pirate.aggression / 100));
  if (advantage < 1.65 - riskTolerance * 0.65 || own <= 0) return 0;
  return advantage * (target.rival ? 0.35 : 0.25 + Math.min(2, target.cargoValue / 20000));
}

export function raidSecurityStrength(
  pirate: SectorNpcState,
  nearby: readonly SectorNpcState[],
  victimId?: string
): number {
  return nearby
    .filter((npc) => npc.id !== victimId && availableRaidDefender(pirate, npc))
    .reduce((sum, npc) => sum + raidCombatStrength(npc), 0);
}

export function raidOpportunity(
  pirate: SectorNpcState,
  victim: SectorNpcState,
  nearby: readonly SectorNpcState[]
): number {
  if (
    !npcAvailableForCombat(victim) ||
    pirate.id === victim.id ||
    protectedFromPirate(pirate, victim)
  )
    return 0;
  if (victim.pirate && pirateGroupId(victim) === pirateGroupId(pirate)) return 0;
  const intel = victim.marketIntel?.[victim.locationId]?.entries;
  const cargoValue = Object.entries(victim.cargo).reduce(
    (sum, [id, units]) => sum + Math.max(0, units) * (intel?.[id]?.price ?? 100),
    0
  );
  return raidTargetScore(
    pirate,
    { strength: raidCombatStrength(victim), cargoValue, rival: victim.pirate === true },
    raidSecurityStrength(pirate, nearby, victim.id)
  );
}
