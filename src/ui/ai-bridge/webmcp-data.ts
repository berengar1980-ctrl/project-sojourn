export type BridgeReadKind = 'state' | 'catalog' | 'diagnostics';
export type BridgeKind = BridgeReadKind | 'planning' | 'command';
export type BridgeInvoke = (kind: BridgeKind, payload?: unknown) => unknown;

const PAGE_LENGTH = 12000;
const MAX_PATH_DEPTH = 20;

export const readInputSchema = {
  type: 'object',
  properties: {
    captureId: {
      type: 'integer',
      minimum: 1,
      description: 'Optional: reuse the last capture of this dataset for consistent paging.',
    },
    path: {
      type: 'array',
      maxItems: MAX_PATH_DEPTH,
      items: {
        anyOf: [
          { type: 'string', maxLength: 128 },
          { type: 'integer', minimum: 0 },
        ],
      },
      description:
        'Optional path of object property names and array indices within the captured data.',
    },
    offset: {
      type: 'integer',
      minimum: 0,
      description: 'Character offset from nextOffset when a selected section exceeds one page.',
    },
  },
  additionalProperties: false,
};

function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new Error('Expected tool arguments object');
  return value as Record<string, unknown>;
}

function pathPart(value: unknown): value is string | number {
  return (
    (typeof value === 'string' && value.length <= 128) ||
    (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0)
  );
}

function parseReadArgs(input: unknown) {
  const args = object(input ?? {});
  const path = args.path ?? [];
  if (!Array.isArray(path) || path.length > MAX_PATH_DEPTH || !path.every(pathPart))
    throw new Error('Invalid diagnostic path');
  const offset = args.offset ?? 0;
  if (typeof offset !== 'number' || !Number.isSafeInteger(offset) || offset < 0)
    throw new Error('Invalid offset');
  const captureId = args.captureId;
  if (
    captureId !== undefined &&
    (typeof captureId !== 'number' || !Number.isSafeInteger(captureId) || captureId <= 0)
  )
    throw new Error('Invalid captureId');
  if (offset > 0 && captureId === undefined)
    throw new Error('Continue with the previous captureId');
  return { path, offset, captureId };
}

function valueAt(root: unknown, path: readonly (string | number)[]): unknown {
  let value = root;
  for (const key of path) {
    if (!value || typeof value !== 'object' || !Object.hasOwn(value, key))
      throw new Error('Diagnostic path not found: ' + key);
    value = (value as Record<string, unknown>)[key];
  }
  return value;
}

function page(value: unknown, offset: number) {
  const json = JSON.stringify(value);
  if (json === undefined) throw new Error('No JSON data at path');
  if (offset > json.length) throw new Error('Offset exceeds selected section');
  if (offset === 0 && json.length <= PAGE_LENGTH) return { value, nextOffset: null };
  let end = Math.min(json.length, offset + PAGE_LENGTH);
  // Do not split a UTF-16 surrogate pair between pages.
  if (end < json.length && /[\uD800-\uDBFF]/.test(json[end - 1]!)) end--;
  return {
    jsonChunk: json.slice(offset, end),
    nextOffset: end < json.length ? end : null,
    totalCharacters: json.length,
    ...(Array.isArray(value)
      ? { arrayLength: value.length }
      : value && typeof value === 'object'
        ? { childKeys: Object.keys(value).slice(0, 100) }
        : {}),
  };
}

/** A read capture is detached and only retained for the duration of the active bridge lease. */
export function createWebMcpDataReader(invoke: BridgeInvoke, signal?: AbortSignal) {
  const captures = new Map<BridgeReadKind, { id: number; data: unknown }>();
  signal?.addEventListener('abort', () => captures.clear(), { once: true });
  let nextId = 0;
  return (kind: BridgeReadKind, input: unknown) => {
    if (signal?.aborted) throw new Error('AI Bridge disabled');
    const { path, offset, captureId } = parseReadArgs(input);
    let entry = captures.get(kind);
    if (captureId === undefined) {
      // The same JSON contract as the HTTP bridge, without live mutable references.
      entry = { id: ++nextId, data: JSON.parse(JSON.stringify(invoke(kind))) };
      captures.set(kind, entry);
    } else if (!entry || entry.id !== captureId) {
      throw new Error('Capture expired; omit captureId to read current data');
    }
    return {
      captureId: entry.id,
      dataset: kind,
      path,
      ...page(valueAt(entry.data, path), offset),
    };
  };
}
