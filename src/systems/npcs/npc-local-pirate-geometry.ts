import type { WorldPoint } from '../../core/world-types';
import type { FieldRouteObstacle, FieldRouteState } from '../navigation/field-ship-routing';
import { hashId } from './npc-mining-targets';
import type { PhysicalShipState } from '../../core/physical-ship-state';

export interface PirateRuntime extends PhysicalShipState {
  readonly npcId: string;
  readonly speed: number;
  awaitingCombat: boolean;
  routeState?: FieldRouteState;
}

/** Resolve only exact overlapping spawn poses. Ordinary traffic separation
 * remains with the shared route planner; this is never run on duel ships.
 */
export function separateCoincidentSpawn(
  pirate: PirateRuntime,
  others: ReadonlyMap<string, PirateRuntime>
): void {
  for (const other of others.values()) {
    if (other.npcId === pirate.npcId || other.awaitingCombat) continue;
    const gap = Math.hypot(
      pirate.position.x - other.position.x,
      pirate.position.y - other.position.y
    );
    if (gap > 1) continue;
    const heading = (hashId(pirate.npcId + ':' + other.npcId) % 6283) / 1000;
    pirate.position = {
      x: other.position.x + Math.cos(heading) * 100,
      y: other.position.y + Math.sin(heading) * 100,
    };
    delete pirate.routeState;
  }
}

/** Standalone callers without a field authority retain their original routing inputs. */
export function standalonePirateObstacles(
  selfId: string,
  targetId: string,
  ships: ReadonlyMap<string, PirateRuntime>,
  workers: ReadonlyArray<{ npcId: string; position: WorldPoint }>
): FieldRouteObstacle[] {
  return [
    ...[...ships.values()]
      .filter((other) => other.npcId !== selfId)
      .map((other) => ({
        id: other.npcId,
        position: other.position,
        radius: 40,
        velocity: other.velocity,
      })),
    ...workers
      .filter((worker) => worker.npcId !== targetId)
      .map((worker) => ({ id: worker.npcId, position: worker.position, radius: 45 })),
  ];
}
