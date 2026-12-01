import type { SectorNpcState } from '../../core/npc-types';
import type { AmbushContact } from './career-fleet-encounter';
import type { EngagementRuntime } from './star-map-engagement-runtime-types';
import type { StrategicCombatArenaOptions } from './strategic-combat-types';
import { npcCombatant } from './npc-combatant-setup';

type BeginCombat = (
  runtime: EngagementRuntime,
  target: SectorNpcState,
  arena: StrategicCombatArenaOptions,
  playerInitiated: boolean
) => void;

function arrival(index: number, count: number): AmbushContact {
  const angle = (index * 2 * Math.PI) / count;
  return {
    position: { x: 1200 + Math.cos(angle) * 420, y: 900 + Math.sin(angle) * 420 },
    headingRadians: angle + Math.PI,
    targetId: 'player',
  };
}

function eligible(npc: SectorNpcState, ids: readonly string[], locationId: string): boolean {
  return Boolean(
    ids.includes(npc.id) &&
    npc.pirate &&
    npc.locationId === locationId &&
    npc.hullHp > 0 &&
    !npc.travel &&
    !npc.combatMovement &&
    !(npc.combatRecoverySeconds ?? 0) &&
    npc.retiredUntilDay === undefined &&
    npcCombatant(npc)
  );
}

/** Enroll actual ambushing NPCs into the normal campaign fleet, not a second combat mode. */
export function startFreightAmbush(
  runtime: EngagementRuntime,
  ids: readonly string[],
  locationId: string,
  begin: BeginCombat
): boolean {
  const { options } = runtime;
  const nav = options.navigation.getSnapshot();
  if (
    runtime.playerCombat ||
    nav.currentLocationId !== locationId ||
    nav.isTravelling ||
    options.isPlayerInCampaignSystem?.() ||
    options.inStarMap?.() === false
  ) {
    return false;
  }
  const ships = options.sectorNpcs.npcs.filter((npc) => eligible(npc, ids, locationId));
  if (ships.length < 3) return false;
  const first = ships[0]!;
  const contact = arrival(0, ships.length);
  begin(
    runtime,
    first,
    {
      width: 2400,
      height: 1800,
      attackerPosition: { x: 1200, y: 900 },
      defenderPosition: contact.position,
      defenderHeadingRadians: contact.headingRadians,
      obstacles: [],
    },
    false
  );
  if (!runtime.playerFleet) return false;
  const reinforcements = new Map(
    ships.slice(1).map((npc, index) => [npc.id, arrival(index + 1, ships.length)])
  );
  runtime.playerFleet.joinNearby(
    nav.currentPosition,
    ships.slice(1),
    (npc) => options.sectorNpcs.livePosition(npc),
    (npc) => options.sectorNpcs.markEngaged(npc, 'player', 'player', 'Frachtnotruf · Hinterhalt'),
    reinforcements
  );
  return true;
}
