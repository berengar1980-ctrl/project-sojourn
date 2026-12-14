import type { BoardingMapDefinition } from '../../core/boarding-types';

type FloorStyle = NonNullable<BoardingMapDefinition['floorStyle']>;

const directions = [
  [1, 0],
  [1, -1],
  [0, -1],
  [-1, 0],
  [-1, 1],
  [0, 1],
] as const;

/**
 * # = plain wall, P = piped wall, D/d = plain/piped door,
 * L = right-angle wall return, 0–5 = directional cover, . = floor.
 */
function deck(
  id: string,
  name: string,
  floorStyle: FloorStyle,
  plan: readonly string[]
): BoardingMapDefinition {
  const columns = plan[0]?.length ?? 0;
  if (!columns || plan.some((line) => line.length !== columns)) {
    throw new Error('Ungültiger Deckplan: ' + id);
  }
  const walls: string[] = [];
  const doors: BoardingMapDefinition['doors'][number][] = [];
  const cover: BoardingMapDefinition['cover'][number][] = [];
  const wallVisuals: Record<string, NonNullable<BoardingMapDefinition['wallVisuals']>[string]> = {};
  const links = (q: number, r: number, pattern: RegExp) =>
    directions.flatMap(([dq, dr], i) => (pattern.test(plan[r + dr]?.[q + dq] ?? '') ? [i] : []));
  for (const [r, line] of plan.entries()) {
    for (const [q, symbol] of [...line].entries()) {
      const key = q + ',' + r;
      if (/[#PL]/.test(symbol)) walls.push(key);
      if (/[Dd]/.test(symbol)) doors.push({ id: 'door-' + q + '-' + r, q, r });
      if (/[0-5]/.test(symbol)) cover.push({ q, r, side: Number(symbol) });
      if (!/[#PLDd]/.test(symbol)) continue;
      wallVisuals[key] = { pipes: /[Pd]/.test(symbol) };
      if (symbol === 'L') {
        const [inlet] = links(q, r, /[#PLDd]/);
        if (inlet === undefined) throw new Error('Missing corner connection: ' + key);
        wallVisuals[key] = { kind: 'corner_90', pipes: false, rotationDegrees: inlet * 60 };
      }
      if (symbol === 'P') {
        const pipeLinks = links(q, r, /[Pd]/);
        const inlet = pipeLinks[0];
        if (pipeLinks.length === 1 && inlet !== undefined) {
          wallVisuals[key] = {
            kind: 'terminal',
            pipes: true,
            turn: inlet % 3,
            inlet: inlet < 3 ? 'right' : 'left',
          };
        }
      }
    }
  }
  return { id, name, columns, rows: plan.length, walls, doors, cover, wallVisuals, floorStyle };
}

export const boardingMaps: readonly BoardingMapDefinition[] = [
  deck('long-corridor', 'Langer Gang', 'steel', [
    '#########',
    '...3.0...',
    '.#PPPPP#.',
    '..0...3..',
    '..##D##..',
    '....2....',
    '#########',
  ]),
  deck('bulkhead-door', 'Schott mit Tür', 'steel', [
    '#########',
    '..0.#....',
    '....#....',
    '...0D3...',
    '....#....',
    '....#.3..',
    '#########',
  ]),
  deck('security-corridor', 'Sicherheitskorridor', 'steel', [
    '###########',
    '..0.....3..',
    '...##D##...',
    '..0.....3..',
    '....#D#....',
    '...0...3...',
    '###########',
  ]),
  deck('cross-wall', 'Querwand', 'steel', [
    '###########',
    '.....5.....',
    '..L##D###..',
    '..0.....3..',
    '..###D##L..',
    '.....2.....',
    '###########',
  ]),
  deck('central-breach', 'Zentraler Durchbruch', 'maintenance', [
    '###########',
    '...#...#...',
    '...P...P...',
    '..0d.2.d3..',
    '...P...P...',
    '...#...#...',
    '###########',
  ]),
];

const wreckDecks: readonly BoardingMapDefinition[] = [
  deck('wreck-corridors', 'Korridorlabyrinth', 'steel', [
    '###########',
    '...#...#...',
    '...D...D...',
    '..0#...#3..',
    '...#...#...',
    '...D...D...',
    '...#...#...',
    '....0.3....',
    '###########',
  ]),
  deck('wreck-double-deck', 'Doppeldeck-Verbindung', 'grate', [
    '#############',
    '....0...3....',
    '..##D###D##..',
    '.............',
    '..3..0.3..0..',
    '..##D###D##..',
    '....0...3....',
    '.............',
    '#############',
  ]),
  deck('wreck-engine', 'Maschinenraum', 'grate', [
    '#############',
    '.............',
    '..0.PPPPP.3..',
    '.............',
    '...#D###D#...',
    '.............',
    '..3.PPPPP.0..',
    '.............',
    '#############',
  ]),
  deck('wreck-cargo', 'Verstellter Frachtraum', 'steel', [
    '#############',
    '.............',
    '..0..3....0..',
    '...##..##....',
    '.............',
    '....##..##...',
    '..3....0..3..',
    '.............',
    '#############',
  ]),
  deck('wreck-quarters', 'Mannschaftsquartiere', 'steel', [
    '#############',
    '...#...#.....',
    '...D...D.....',
    '...#...#.....',
    '..0.......3..',
    '.....#...#...',
    '.....D...D...',
    '.....#...#...',
    '#############',
  ]),
  deck('wreck-bridge', 'Brückendeck', 'maintenance', [
    '###########',
    '...........',
    '...0...3...',
    '...##D##...',
    '...........',
    '..0..2..3..',
    '....#.#....',
    '...........',
    '###########',
  ]),
  deck('wreck-reactor', 'Reaktorring', 'grate', [
    '#############',
    '.............',
    '....#PPP#....',
    '...#.....#...',
    '..0D..2..D3..',
    '...#.....#...',
    '....#PPP#....',
    '.............',
    '#############',
  ]),
  deck('wreck-medbay', 'Isolationsstation', 'maintenance', [
    '###########',
    '...#...#...',
    '...D...D...',
    '...#...#...',
    '..0.....3..',
    '...#...#...',
    '...D...D...',
    '...#...#...',
    '###########',
  ]),
];

export function boardingMapById(id: string): BoardingMapDefinition | null {
  return [...boardingMaps, ...wreckDecks].find((map) => map.id === id) ?? null;
}

export const boardingWreckDecks: readonly BoardingMapDefinition[] = wreckDecks;
