import { attackSalvageNpc } from './game-controller-salvage-attack';
import type { SalvageSceneRuntime } from './game-controller-salvage-types';

export function attackSceneNpc(
  context: SalvageSceneRuntime,
  id: string,
  playerInitiated = true
): void {
  attackSalvageNpc(
    context.options,
    context.field,
    context.service,
    context.npcSalvage,
    context.pirates,
    id,
    playerInitiated,
    context.drone
  );
}
