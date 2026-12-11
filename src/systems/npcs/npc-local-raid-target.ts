import type { SectorNpcState } from '../../core/npc-types';
import type { WorldPoint } from '../../core/world-types';
import type { PirateRuntime } from './npc-local-pirate-geometry';
import { npcMayTargetNpc, protectedFromPirate, rivalPirateGroups } from './npc-combat-ai';
import {
  raidOpportunity,
  raidSecurityStrength,
  raidTargetScore,
  type RaidTarget,
} from './npc-raid-risk';

export function nearestRaidPrey(
  ships: ReadonlyMap<string, PirateRuntime>,
  pirate: PirateRuntime,
  npc: SectorNpcState,
  npcs: readonly SectorNpcState[],
  miners: ReadonlyArray<{ npcId: string; position: WorldPoint; inCombat?: boolean }>,
  player: WorldPoint | null,
  playerThreat?: RaidTarget
) {
  const byId = new Map(npcs.map((other) => [other.id, other]));
  let nearest: { id: string; position: WorldPoint } | undefined;
  let bestDistance = Infinity;
  const consider = (id: string, position: WorldPoint): void => {
    const victim = byId.get(id);
    const opportunity = victim
      ? raidOpportunity(npc, victim, npcs)
      : id === 'player'
        ? raidTargetScore(
            npc,
            playerThreat ?? { strength: 100, cargoValue: 0 },
            raidSecurityStrength(npc, npcs)
          )
        : 0;
    if (opportunity <= 0) return;
    const distance =
      Math.hypot(position.x - pirate.position.x, position.y - pirate.position.y) / opportunity;
    if (!nearest || distance < bestDistance) {
      nearest = { id, position };
      bestDistance = distance;
    }
  };
  // Preserve the original stable sort's tie order: rivals, loaded freighters,
  // workers, then the player. Map iteration is the snapshot's original order.
  for (const ship of ships.values()) {
    const other = byId.get(ship.npcId);
    if (other && rivalPirateGroups(npc, other) && npcMayTargetNpc(npc, other))
      consider(other.id, ship.position);
  }
  for (const ship of ships.values()) {
    const other = byId.get(ship.npcId);
    if (
      other &&
      other.job === 'freighter' &&
      npcMayTargetNpc(npc, other) &&
      !protectedFromPirate(npc, other) &&
      Object.values(other.cargo).some((amount) => amount > 0)
    )
      consider(other.id, ship.position);
  }
  for (const miner of miners) {
    const worker = byId.get(miner.npcId);
    if (miner.inCombat || miner.npcId === pirate.npcId) continue;
    if (worker && protectedFromPirate(npc, worker)) continue;
    consider(miner.npcId, miner.position);
  }
  if (player) consider('player', player);
  return nearest;
}
