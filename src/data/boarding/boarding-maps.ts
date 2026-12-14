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
 * L = right-angle wall return, O = full-height pillar, . = floor.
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
  const pillars: string[] = [];
  const wallVisuals: Record<string, NonNullable<BoardingMapDefinition['wallVisuals']>[string]> = {};
  const links = (q: number, r: number, pattern: RegExp) =>
    directions.flatMap(([dq, dr], i) => (pattern.test(plan[r + dr]?.[q + dq] ?? '') ? [i] : []));
  for (const [r, line] of plan.entries()) {
    for (const [q, symbol] of [...line].entries()) {
      const key = q + ',' + r;
      if (/[#PL]/.test(symbol)) walls.push(key);
      if (/[Dd]/.test(symbol)) doors.push({ id: 'door-' + q + '-' + r, q, r });
      if (symbol === 'O') pillars.push(key);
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
  return {
    id,
    name,
    columns,
    rows: plan.length,
    walls,
    doors,
    cover: [],
    pillars,
    wallVisuals,
    floorStyle,
    ...(!id.startsWith('wreck-') ? { extraction: { q: 0, r: 3 } } : {}),
  };
}

export const boardingMaps: readonly BoardingMapDefinition[] = [
  deck('long-corridor', 'Langer Gang', 'steel', [
    '#########',
    '.........',
    '.#PPPPP#.',
    '.........',
    '..##D##..',
    '.........',
    '#########',
  ]),
  deck('bulkhead-door', 'Schott mit Tür', 'steel', [
    '#########',
    '....#....',
    '....#.O..',
    '....D....',
    '..O.#....',
    '....#....',
    '#########',
  ]),
  deck('security-corridor', 'Sicherheitskorridor', 'steel', [
    '###########',
    '...........',
    '...##D##...',
    '..O.....O..',
    '....#D#....',
    '...........',
    '###########',
  ]),
  deck('cross-wall', 'Querwand', 'steel', [
    '###########',
    '...........',
    '..L##D###..',
    '...........',
    '..###D##L..',
    '...........',
    '###########',
  ]),
  deck('central-breach', 'Zentraler Durchbruch', 'maintenance', [
    '###########',
    '...#...#...',
    '...P...P...',
    '...d.O.d...',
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
    '...#.O.#...',
    '...#...#...',
    '...D...D...',
    '...#...#O..',
    '...........',
    '###########',
  ]),
  deck('wreck-double-deck', 'Doppeldeck-Verbindung', 'grate', [
    '#############',
    '.............',
    '..##D###D##..',
    '.............',
    '..O..........',
    '..##D###D##..',
    '..........O..',
    '.............',
    '#############',
  ]),
  deck('wreck-engine', 'Maschinenraum', 'grate', [
    '#############',
    '.............',
    '..O.PPPPP.O..',
    '.............',
    '...#D###D#...',
    '.............',
    '..O.PPPPP.O..',
    '.............',
    '#############',
  ]),
  deck('wreck-cargo', 'Verstellter Frachtraum', 'steel', [
    '#############',
    '.............',
    '.....O....O..',
    '...##..##....',
    '.............',
    '....##..##...',
    '..O....O.....',
    '.............',
    '#############',
  ]),
  deck('wreck-quarters', 'Mannschaftsquartiere', 'steel', [
    '#############',
    '...#...#.....',
    '...D.O.D.....',
    '...#...#.O...',
    '.............',
    '.....#...#...',
    '.....D...D...',
    '.....#...#...',
    '#############',
  ]),
  deck('wreck-bridge', 'Brückendeck', 'maintenance', [
    '###########',
    '...........',
    '...O.......',
    '...##D##...',
    '...........',
    '........O..',
    '....#.#....',
    '...........',
    '###########',
  ]),
  deck('wreck-reactor', 'Reaktorring', 'grate', [
    '#############',
    '.............',
    '....#PPP#.O..',
    '...#.....#...',
    '...D..O..D...',
    '...#.....#...',
    '....#PPP#....',
    '.............',
    '#############',
  ]),
  deck('wreck-medbay', 'Isolationsstation', 'maintenance', [
    '###########',
    '...#...#...',
    '...D.O.D...',
    '...#...#...',
    '...........',
    '...#...#...',
    '...D.O.D...',
    '...#...#...',
    '###########',
  ]),
];

export function boardingMapById(id: string): BoardingMapDefinition | null {
  return [...boardingMaps, ...wreckDecks].find((map) => map.id === id) ?? null;
}

export const boardingWreckDecks: readonly BoardingMapDefinition[] = wreckDecks;
