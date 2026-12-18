export interface ShipInsignia {
  /** Zero-based row-major atlas cell. */
  readonly symbol: number;
  readonly color: string;
}

export const INSIGNIA_COLUMNS = 10;
export const INSIGNIA_COUNT = 100;
export const INSIGNIA_CELL_SIZE = 128;
export const INSIGNIA_ASSET = '/factions/insignias.png';

export const FACTION_INSIGNIAS = {
  pirates: { symbol: 0, color: '#f0be5b' },
  pirates2: { symbol: 1, color: '#e04c44' },
  terran_directorate: { symbol: 74, color: '#68bdd2' },
  free_traders: { symbol: 98, color: '#d3e2e8' },
  corsairs: { symbol: 26, color: '#adadb9' },
  veylan: { symbol: 38, color: '#b88ce5' },
  mercator: { symbol: 82, color: '#72c795' },
} as const satisfies Record<string, ShipInsignia>;

export const DEFAULT_PLAYER_INSIGNIA: ShipInsignia = { symbol: 12, color: '#e4e9f0' };
export const DEFAULT_TEAMS: readonly [ShipInsignia, ShipInsignia] = [
  { symbol: 3, color: '#6cc9ed' },
  { symbol: 4, color: '#ea7866' },
];

export function validateInsignia(value: unknown): ShipInsignia {
  if (!value || typeof value !== 'object') throw new Error('Ungültiges Schiffssymbol.');
  const { symbol, color } = value as Partial<ShipInsignia>;
  if (
    typeof symbol !== 'number' ||
    !Number.isInteger(symbol) ||
    symbol < 0 ||
    symbol >= INSIGNIA_COUNT ||
    typeof color !== 'string' ||
    !/^#[0-9a-f]{6}$/i.test(color)
  ) {
    throw new Error('Ungültiges Schiffssymbol oder Farbe.');
  }
  return { symbol, color: color.toLowerCase() };
}

export function atlasCell(symbol: number) {
  return {
    x: (symbol % INSIGNIA_COLUMNS) * INSIGNIA_CELL_SIZE,
    y: Math.floor(symbol / INSIGNIA_COLUMNS) * INSIGNIA_CELL_SIZE,
  };
}

export function pirateInsignia(mark: 'broken-spear' | 'black-tide'): ShipInsignia {
  return FACTION_INSIGNIAS[mark === 'black-tide' ? 'pirates2' : 'pirates'];
}

/** Visual affiliation is derived from existing NPC identity, not combat-team state. */
export function npcInsignia(npc: {
  readonly job: string;
  readonly factionId?: string;
  readonly pirate?: boolean;
  readonly pirateMark?: 'broken-spear' | 'black-tide';
  readonly tradeCharter?: string;
}): ShipInsignia {
  if (npc.factionId === 'pirates' || npc.factionId === 'pirates2')
    return FACTION_INSIGNIAS[npc.factionId];
  if (npc.pirateMark) return pirateInsignia(npc.pirateMark);
  if (npc.pirate || npc.job === 'pirate') return FACTION_INSIGNIAS.corsairs;
  if (npc.job === 'patrol') return FACTION_INSIGNIAS.terran_directorate;
  if (npc.tradeCharter === 'veylan' || npc.tradeCharter === 'mercator')
    return FACTION_INSIGNIAS[npc.tradeCharter];
  return FACTION_INSIGNIAS.free_traders;
}

export function validateTeamInsignias(teams: readonly [ShipInsignia, ShipInsignia]) {
  const first = validateInsignia(teams[0]);
  const second = validateInsignia(teams[1]);
  if (first.symbol === second.symbol) throw new Error('Die Teams brauchen verschiedene Symbole.');
  return [first, second] as const;
}
