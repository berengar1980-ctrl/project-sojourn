import type {
  BoardingHex,
  BoardingMapDefinition,
  BoardingTeam,
  BoardingUnit,
} from '../../core/boarding-types';
import {
  BOARDING_MODEL_CLEARANCE,
  boardingDeckPoint,
  boardingDeckWallHit,
} from '../../core/boarding-deck-geometry';

const DIRECTIONS = [
  [1, 0],
  [1, -1],
  [0, -1],
  [-1, 0],
  [-1, 1],
  [0, 1],
] as const;

export function boardingHexKey(q: number, r: number): string {
  return q + ',' + r;
}

export function boardingHexDistance(first: BoardingHex, second: BoardingHex): number {
  const firstY = -first.q - first.r;
  const secondY = -second.q - second.r;
  return Math.max(
    Math.abs(first.q - second.q),
    Math.abs(firstY - secondY),
    Math.abs(first.r - second.r)
  );
}

export function boardingHexNeighbours(
  map: BoardingMapDefinition,
  hex: BoardingHex
): readonly BoardingHex[] {
  return DIRECTIONS.map(([dq, dr]) => ({ q: hex.q + dq, r: hex.r + dr })).filter(
    (entry) => entry.q >= 0 && entry.r >= 0 && entry.q < map.columns && entry.r < map.rows
  );
}

export function boardingDoorAt(
  map: BoardingMapDefinition,
  q: number,
  r: number
): BoardingMapDefinition['doors'][number] | null {
  return map.doors.find((door) => door.q === q && door.r === r) ?? null;
}

function wallOrDoorBlocked(
  map: BoardingMapDefinition,
  doorStates: Readonly<Record<string, boolean>>,
  q: number,
  r: number
): boolean {
  if (map.walls.includes(boardingHexKey(q, r))) return true;
  if (map.deckWalls) return false;
  const door = boardingDoorAt(map, q, r);
  return door ? !doorStates[door.id] : false;
}

export function boardingHexBlocked(
  map: BoardingMapDefinition,
  doorStates: Readonly<Record<string, boolean>>,
  q: number,
  r: number
): boolean {
  if (q < 0 || r < 0 || q >= map.columns || r >= map.rows) return true;
  if (map.deckWalls) {
    const point = boardingDeckPoint({ q, r });
    if (deckWallBlocks(map, doorStates, point, point, BOARDING_MODEL_CLEARANCE)) return true;
  }
  const pillar = map.pillars?.includes(boardingHexKey(q, r));
  return wallOrDoorBlocked(map, doorStates, q, r) || Boolean(pillar);
}

function deckWallBlocks(
  map: BoardingMapDefinition,
  doors: Readonly<Record<string, boolean>>,
  from: ReturnType<typeof boardingDeckPoint>,
  to: ReturnType<typeof boardingDeckPoint>,
  clearance: number
): boolean {
  return Boolean(
    map.deckWalls?.some((wall) => {
      const closed = !wall.doorId || !doors[wall.doorId];
      return closed && boardingDeckWallHit(from, to, wall, clearance);
    })
  );
}

/** Every move is a single axial neighbor step with a swept model clearance test. */
export function boardingCanTraverse(
  map: BoardingMapDefinition,
  doors: Readonly<Record<string, boolean>>,
  from: BoardingHex,
  to: BoardingHex
): boolean {
  if (boardingHexDistance(from, to) !== 1) return false;
  if (boardingHexBlocked(map, doors, from.q, from.r)) return false;
  if (boardingHexBlocked(map, doors, to.q, to.r)) return false;
  return !deckWallBlocks(
    map,
    doors,
    boardingDeckPoint(from),
    boardingDeckPoint(to),
    BOARDING_MODEL_CLEARANCE
  );
}

/** Orthogonal door controls may be between hex centers, but must be physically reachable. */
export function boardingCanOpenDoor(
  map: BoardingMapDefinition,
  doors: Readonly<Record<string, boolean>>,
  unit: BoardingHex,
  door: BoardingMapDefinition['doors'][number]
): boolean {
  if (doors[door.id]) return false;
  const wall = map.deckWalls?.find((entry) => entry.doorId === door.id);
  if (!wall) return boardingHexDistance(unit, door) === 1;
  const point = boardingDeckPoint(unit);
  const x = Math.max(wall.x1, Math.min(point.x, wall.x2));
  const z = Math.max(wall.z1, Math.min(point.z, wall.z2));
  if (Math.hypot(point.x - x, point.z - z) > 2.8) return false;
  const center = { x: (wall.x1 + wall.x2) / 2, z: (wall.z1 + wall.z2) / 2 };
  return !deckWallBlocks(map, { ...doors, [door.id]: true }, point, center, 0);
}

/** Path distances for AI navigation, not a second movement implementation. */
export function boardingNavigationDistances(
  map: BoardingMapDefinition,
  target: BoardingHex
): Readonly<Record<string, number>> {
  const doors = Object.fromEntries(map.doors.map((door) => [door.id, true]));
  const distances: Record<string, number> = { [boardingHexKey(target.q, target.r)]: 0 };
  const queue = [target];
  while (queue.length) {
    const current = queue.shift()!;
    const cost = distances[boardingHexKey(current.q, current.r)]! + 1;
    for (const next of boardingHexNeighbours(map, current)) {
      const key = boardingHexKey(next.q, next.r);
      if (distances[key] !== undefined || !boardingCanTraverse(map, doors, current, next)) {
        continue;
      }
      distances[key] = cost;
      queue.push(next);
    }
  }
  return distances;
}

export function boardingUnitAt(
  units: readonly BoardingUnit[],
  q: number,
  r: number,
  ignoredUnitId?: string
): BoardingUnit | null {
  const unit = units.find((entry) => {
    if (entry.id === ignoredUnitId || entry.hp <= 0 || entry.withdrawn) return false;
    return entry.q === q && entry.r === r;
  });
  return unit ?? null;
}

interface CubePoint {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

function cubeRound(point: CubePoint): CubePoint {
  let x = Math.round(point.x);
  let y = Math.round(point.y);
  let z = Math.round(point.z);
  const xDiff = Math.abs(x - point.x);
  const yDiff = Math.abs(y - point.y);
  const zDiff = Math.abs(z - point.z);
  if (xDiff > yDiff && xDiff > zDiff) x = -y - z;
  else if (yDiff > zDiff) y = -x - z;
  else z = -x - y;
  return { x, y, z };
}

function lineHexes(first: BoardingHex, second: BoardingHex): readonly BoardingHex[] {
  const distance = boardingHexDistance(first, second);
  if (distance <= 1) return [];
  const a = { x: first.q, z: first.r, y: -first.q - first.r };
  const b = { x: second.q, z: second.r, y: -second.q - second.r };
  const result: BoardingHex[] = [];
  for (let step = 1; step < distance; step += 1) {
    const ratio = step / distance;
    const rounded = cubeRound({
      x: a.x + (b.x - a.x) * ratio,
      y: a.y + (b.y - a.y) * ratio,
      z: a.z + (b.z - a.z) * ratio,
    });
    result.push({ q: rounded.x, r: rounded.z });
  }
  return result;
}

export function boardingHasLineOfSight(
  map: BoardingMapDefinition,
  doorStates: Readonly<Record<string, boolean>>,
  first: BoardingHex,
  second: BoardingHex
): boolean {
  const blocked = map.deckWalls
    ? deckWallBlocks(map, doorStates, boardingDeckPoint(first), boardingDeckPoint(second), 0)
    : lineHexes(first, second).some((hex) => wallOrDoorBlocked(map, doorStates, hex.q, hex.r));
  return !blocked && !pillarHexes(map).some((pillar) => pillarBlocks(first, second, pillar));
}

function pillarHexes(map: BoardingMapDefinition): BoardingHex[] {
  return (map.pillars ?? []).map((key) => {
    const [q = 0, r = 0] = key.split(',').map(Number);
    return { q, r };
  });
}

// The visual pillar radius is 0.72 world units; adjacent hex centers are 2 units apart.
function pillarBlocks(first: BoardingHex, second: BoardingHex, pillar: BoardingHex): boolean {
  const a = boardingHexPlane(first);
  const b = boardingHexPlane(second);
  const p = boardingHexPlane(pillar);
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lengthSquared = dx * dx + dy * dy;
  if (!lengthSquared) return false;
  const t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / lengthSquared;
  if (t <= 0 || t >= 1) return false;
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy) <= 0.36;
}

export function boardingCanHoldCover(map: BoardingMapDefinition, hex: BoardingHex): boolean {
  if (map.pillars) {
    return pillarHexes(map).some((pillar) => boardingHexDistance(pillar, hex) === 1);
  }
  return map.cover.some((cover) => cover.q === hex.q && cover.r === hex.r);
}

export function boardingInExtractionZone(
  map: BoardingMapDefinition,
  hex: BoardingHex,
  team: BoardingTeam = 'player'
): boolean {
  const start = team === 'player' ? map.extraction : map.enemyEntry;
  if (!start || boardingHexDistance(start, hex) > 2) return false;
  const walkable = (cell: BoardingHex) => !boardingHexBlocked(map, {}, cell.q, cell.r);
  if (!walkable(hex) || !walkable(start)) return false;
  if (boardingHexDistance(start, hex) === 0) return true;
  if (boardingCanTraverse(map, {}, start, hex)) return true;
  return boardingHexNeighbours(map, start).some((cell) => {
    const first = boardingCanTraverse(map, {}, start, cell);
    return first && boardingCanTraverse(map, {}, cell, hex);
  });
}

export function boardingTargetHasCover(
  map: BoardingMapDefinition,
  attacker: BoardingHex,
  target: BoardingHex
): boolean {
  if (map.pillars) {
    return pillarHexes(map).some(
      (pillar) =>
        boardingHexDistance(pillar, target) === 1 &&
        boardingInOverwatchArc(target, pillar, attacker) &&
        !pillarBlocks(attacker, target, pillar)
    );
  }
  if (map.cover.length === 0) return false;
  const directionQ = Math.sign(attacker.q - target.q);
  const directionR = Math.sign(attacker.r - target.r);
  return map.cover.some((cover) => {
    if (cover.q !== target.q || cover.r !== target.r) return false;
    const vector = DIRECTIONS[cover.side];
    return vector
      ? Math.sign(vector[0]) === directionQ && Math.sign(vector[1]) === directionR
      : false;
  });
}

/** Axial hex coordinates projected into a regular flat 2-D plane. */
export function boardingHexPlane(hex: BoardingHex): { x: number; y: number } {
  return { x: hex.q + hex.r * 0.5, y: hex.r * 0.8660254037844386 };
}

/** A 120-degree forward fire-watch sector, centred on the explicitly selected hex. */
export function boardingInOverwatchArc(
  source: BoardingHex,
  aim: BoardingHex,
  test: BoardingHex
): boolean {
  const first = boardingHexPlane(source);
  const second = boardingHexPlane(aim);
  const third = boardingHexPlane(test);
  const ax = second.x - first.x;
  const ay = second.y - first.y;
  const bx = third.x - first.x;
  const by = third.y - first.y;
  const magnitude = Math.hypot(ax, ay) * Math.hypot(bx, by);
  return magnitude > 0 && (ax * bx + ay * by) / magnitude >= 0.5;
}

/** Fire-watchers do not deliberately fire through another member of their own team. */
export function boardingAllyInFiringLine(
  units: readonly BoardingUnit[],
  source: BoardingUnit,
  target: BoardingUnit
): boolean {
  return lineHexes(source, target).some((hex) =>
    units.some(
      (unit) =>
        unit.id !== source.id &&
        unit.hp > 0 &&
        !unit.withdrawn &&
        unit.team === source.team &&
        unit.q === hex.q &&
        unit.r === hex.r
    )
  );
}
