import type { SectorNpcState } from '../../core/npc-types';
import { isSecurityDrone } from '../../core/security-drone';
import { pirateGroupId } from '../../core/pirate-ports';
import { npcAvailableForCombat, protectedFromPirate } from './npc-combat-ai';

/** A cheap read-only threat estimate; actual combat remains fully physical. */
export function raidCombatStrength(npc: SectorNpcState): number {
  const weapons = npc.installedComponents?.weapon?.length;
  const firepower = weapons === undefined ? (npc.pirate || npc.job === 'patrol' ? 2 : 1) : weapons;
  return Math.max(0, npc.hullHp) * (0.65 + 0.35 * firepower);
}

export function availableRaidDefender(
  pirate: SectorNpcState,
  npc: SectorNpcState
): boolean {
  return (
    npc.id !== pirate.id &&
    npc.locationId === pirate.locationId &&
    isSecurityDrone(npc.id) &&
    !npc.travel &&
    npcAvailableForCombat(npc)
  );
}

export function raidOpportunity(
  pirate: SectorNpcState,
  victim: SectorNpcState,
  nearby: readonly SectorNpcState[]
): number {
  if (
    !npcAvailableForCombat(pirate) ||
    !npcAvailableForCombat(victim) ||
    pirate.id === victim.id ||
    protectedFromPirate(pirate, victim)
  )
    return 0;
  if (victim.pirate && pirateGroupId(victim) === pirateGroupId(pirate)) return 0;
  const own = raidCombatStrength(pirate);
  const resistance = raidCombatStrength(victim);
  const security = nearby
    .filter((npc) => npc.id !== victim.id && availableRaidDefender(pirate, npc))
    .reduce((sum, npc) => sum + raidCombatStrength(npc), 0);
  const cargo = Object.values(victim.cargo).reduce((sum, units) => sum + Math.max(0, units), 0);
  const riskTolerance = Math.max(0, Math.min(1, pirate.aggression / 100));
  const advantage = own / Math.max(1, resistance + security);
  const threshold = 1.65 - riskTolerance * 0.65;
  if (advantage < threshold || own <= 0) return 0;
  return advantage * (victim.pirate ? 0.35 : 0.5 + Math.min(1.5, cargo / 100));
}
