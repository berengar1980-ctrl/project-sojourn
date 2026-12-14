import type { BoardingDeckWall, BoardingMapDefinition } from '../../core/boarding-types';
import {
  BOARDING_MODEL_CLEARANCE,
  BOARDING_WALL_HALF_WIDTH,
  boardingDeckPoint,
  boardingDeckWallHit,
  insideBoardingDeck,
} from '../../core/boarding-deck-geometry';

import { boardingDeckSpecs, type DeckSpec } from './boarding-deck-specs';

function compileDeck(spec: DeckSpec): BoardingMapDefinition {
  const [minX, minZ, maxX, maxZ] = spec.bounds;
  const deckBounds = { minX, minZ, maxX, maxZ };
  const columns = Math.ceil(maxX / 2) + 1;
  const rows = Math.floor(maxZ / Math.sqrt(3)) + 1;
  const deckWalls: BoardingDeckWall[] = spec.walls.map(([x1, z1, x2, z2, pipes, doorId]) => ({
    x1,
    z1,
    x2,
    z2,
    pipes,
    ...(doorId ? { doorId } : {}),
  }));
  const doors = deckWalls.flatMap((wall) => {
    if (!wall.doorId) return [];
    const [, q, r] = wall.doorId.split('-');
    return [{ id: wall.doorId, q: Number(q), r: Number(r) }];
  });
  const walls: string[] = [];
  const solid = deckWalls.filter((wall) => !wall.doorId);
  const margin = BOARDING_MODEL_CLEARANCE + BOARDING_WALL_HALF_WIDTH;
  for (let r = 0; r < rows; r += 1) {
    for (let q = 0; q < columns; q += 1) {
      const point = boardingDeckPoint({ q, r });
      const inside = insideBoardingDeck(deckBounds, point, margin);
      const blocked = solid.some((wall) =>
        boardingDeckWallHit(point, point, wall, BOARDING_MODEL_CLEARANCE)
      );
      if (!inside || blocked) walls.push(q + ',' + r);
    }
  }
  return {
    id: spec.id,
    name: spec.name,
    columns,
    rows,
    walls,
    doors,
    cover: [],
    pillars: spec.pillars,
    floorStyle: spec.floorStyle,
    deckBounds,
    deckWalls,
    extraction: spec.entry,
    enemyEntry: spec.enemyEntry,
  };
}

const all = boardingDeckSpecs.map(compileDeck);
export const boardingMaps: readonly BoardingMapDefinition[] = all.slice(0, 5);
export const boardingWreckDecks: readonly BoardingMapDefinition[] = all.slice(5);

export function boardingMapById(id: string): BoardingMapDefinition | null {
  return all.find((map) => map.id === id) ?? null;
}
