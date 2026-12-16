import type { BridgeInvoke } from './webmcp-data';
import { createSojournSiteTools, type SojournSiteTool } from './webmcp-tools';

interface ModelContext {
  registerTool(tool: SojournSiteTool, options?: { signal: AbortSignal }): void | Promise<void>;
  unregisterTool?(name: string): void | Promise<void>;
}

function supportedContext(): ModelContext | undefined {
  // ChatGPT's Site Tools use document.modelContext. Older drafts used navigator;
  // the newest specification also describes window.toolManager.
  const current = (globalThis.document as (Document & { modelContext?: ModelContext }) | undefined)
    ?.modelContext;
  const legacy = (globalThis.navigator as (Navigator & { modelContext?: ModelContext }) | undefined)
    ?.modelContext;
  const proposed = (globalThis.window as (Window & { toolManager?: ModelContext }) | undefined)
    ?.toolManager;
  return [current, legacy, proposed].find((ctx) => typeof ctx?.registerTool === 'function');
}

interface Registration {
  controller: AbortController;
  names: string[];
  ready: Promise<number>;
}

async function unregisterLegacy(context: ModelContext, names: readonly string[]): Promise<void> {
  if (!context.unregisterTool) return;
  for (const name of names) {
    try {
      await context.unregisterTool(name);
    } catch {
      // Modern implementations already removed the tool when the signal was aborted.
    }
  }
}

async function registerTools(
  context: ModelContext,
  invoke: BridgeInvoke,
  controller: AbortController,
  names: string[]
): Promise<number> {
  const signal = controller.signal;
  const checkActive = (): void => {
    if (signal.aborted) throw new Error('AI Bridge disabled');
  };
  if (signal.aborted) return 0;
  const tools = createSojournSiteTools((kind, payload) => {
    checkActive();
    return invoke(kind, payload);
  }, signal);
  for (const tool of tools) {
    if (signal.aborted) return 0;
    await context.registerTool(
      {
        ...tool,
        async execute(input) {
          // A cached read must also respect revocation, even without calling invoke again.
          checkActive();
          return tool.execute(input);
        },
      },
      { signal }
    );
    names.push(tool.name);
  }
  return signal.aborted ? 0 : names.length;
}

/** One revocable page-local WebMCP registration, serialized across reactivation. */
export function createWebMcpBridge(invoke: BridgeInvoke, context = supportedContext()) {
  let active: Registration | null = null;
  let previous: Promise<unknown> = Promise.resolve();
  function stop(): void {
    if (!active) return;
    const lease = active;
    active = null;
    lease.controller.abort();
    previous = lease.ready
      .catch(() => 0)
      .then(() => (context ? unregisterLegacy(context, lease.names) : undefined));
  }
  function start(): Promise<number> {
    stop();
    if (!context) return Promise.resolve(0);
    const controller = new AbortController();
    const names: string[] = [];
    const ready = previous
      .then(() => registerTools(context, invoke, controller, names))
      .catch(async (error: unknown) => {
        controller.abort();
        await unregisterLegacy(context, names);
        throw error;
      });
    active = { controller, names, ready };
    return ready;
  }
  return { start, stop };
}
