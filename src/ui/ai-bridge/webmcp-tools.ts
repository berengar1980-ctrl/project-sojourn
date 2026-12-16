import {
  createWebMcpDataReader,
  readInputSchema,
  type BridgeInvoke,
  type BridgeReadKind,
} from './webmcp-data';

export interface SojournSiteTool {
  name: string;
  description: string;
  inputSchema: object;
  annotations: { readOnlyHint: boolean };
  execute(input: unknown): Promise<unknown>;
}

const idSchema = { type: 'string', maxLength: 128 };
const optionalComponentKeys = [
  'engineId',
  'armorId',
  'reactorId',
  'shieldId',
  'hullId',
  'sensorId',
  'tractorId',
  'miningId',
  'salvageId',
  'cargoId',
];
const draftSchema = {
  type: 'object',
  properties: {
    shipId: idSchema,
    crewId: idSchema,
    weapons: { type: 'array', items: { anyOf: [idSchema, { type: 'null' }] } },
    mines: { type: 'array', maxItems: 3, items: { anyOf: [idSchema, { type: 'null' }] } },
    ...Object.fromEntries(optionalComponentKeys.map((key) => [key, idSchema])),
  },
  required: ['shipId', 'crewId', 'weapons', 'mines'],
  additionalProperties: false,
};
const multiplier = { type: 'number', minimum: 0.1, maximum: 3 };
const setupSchema = {
  type: 'object',
  properties: {
    budget: { type: 'integer', minimum: 1 },
    map: { type: 'string', description: 'Use a map ID from the Sojourn catalog.' },
    teams: {
      type: 'array',
      minItems: 2,
      maxItems: 2,
      items: { type: 'array', minItems: 1, maxItems: 6, items: draftSchema },
    },
    seed: { anyOf: [{ type: 'integer', minimum: 0, maximum: 2147483647 }, { type: 'null' }] },
    weaponTuning: {
      type: 'array',
      maxItems: 100,
      items: {
        type: 'object',
        properties: {
          weaponId: idSchema,
          shieldDamageMultiplier: multiplier,
          hullDamageMultiplier: multiplier,
          rangeMultiplier: multiplier,
          cooldownMultiplier: multiplier,
        },
        required: ['weaponId'],
        additionalProperties: false,
      },
    },
  },
  required: ['budget', 'map', 'teams'],
  additionalProperties: false,
};

function readTool(
  kind: BridgeReadKind,
  description: string,
  read: ReturnType<typeof createWebMcpDataReader>
): SojournSiteTool {
  return {
    name: 'sojourn_read_' + kind,
    description:
      description +
      ' No arguments captures current data. Use captureId and path for sections; if nextOffset is present, pass it as offset to read the next JSON chunk.',
    inputSchema: readInputSchema,
    annotations: { readOnlyHint: true },
    async execute(input) {
      return read(kind, input);
    },
  };
}

/** The tools deliberately use the existing bridge dispatcher, not a second game controller. */
export function createSojournSiteTools(
  invoke: BridgeInvoke,
  signal?: AbortSignal
): SojournSiteTool[] {
  const read = createWebMcpDataReader(invoke, signal);
  return [
    readTool(
      'state',
      'Read the live fleet lobby or battle, including weapon firing preview.',
      read
    ),
    readTool('catalog', 'Read canonical ship, weapon, crew, component, price and map data.', read),
    readTool(
      'diagnostics',
      'Read full combat checkpoints, current and past combat logs, native fire-control diagnostics, history and game errors.',
      read
    ),
    {
      name: 'sojourn_configure_fleet',
      description:
        'Replace both fleet setups, budget, map and optional test-only weapon multipliers in the lobby. Requires explicit permission for test commands. Use state and catalog IDs. Does not alter career or permanent balance.',
      inputSchema: setupSchema,
      annotations: { readOnlyHint: false },
      async execute(setup) {
        invoke('command', { action: 'configure', setup });
        return { ok: true, message: 'Fleet configuration updated. Read state to verify.' };
      },
    },
    {
      name: 'sojourn_control_battle',
      description:
        'Start, pause, resume or return from the current PvP test battle. Return to lobby ends the running test. Requires explicit permission for test commands.',
      inputSchema: {
        type: 'object',
        properties: {
          action: { type: 'string', enum: ['start', 'pause', 'resume', 'return-to-lobby'] },
        },
        required: ['action'],
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false },
      async execute(input) {
        const action = (input as { action?: unknown } | null)?.action;
        if (
          typeof action !== 'string' ||
          !['start', 'pause', 'resume', 'return-to-lobby'].includes(action)
        )
          throw new Error('Unsupported battle control action');
        invoke('command', { action });
        return { ok: true, message: 'Test command applied. Read state to verify.' };
      },
    },
  ];
}
