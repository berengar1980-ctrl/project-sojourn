import { createBridgeErrorCapture } from './bridge-error-capture';
import { createWebMcpBridge } from './webmcp-bridge';
import type { BridgeKind } from './webmcp-data';
export interface BridgeRequest {
  readonly id: string;
  readonly kind: BridgeKind;
  readonly payload?: unknown;
}
interface BridgeCredentials {
  readonly browserToken: string;
  readonly accessToken: string;
}
const BASE = '/__sojourn/ai';

async function post(path: string, token?: string, data?: unknown): Promise<unknown> {
  const response = await fetch(BASE + path, {
    method: 'POST',
    headers: {
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(data ?? {}),
    cache: 'no-store',
    signal: AbortSignal.timeout(6000),
  });
  if (!response.ok) {
    if (path === '/reply' && response.status === 409) return null;
    const result = await response.json().catch(() => null);
    throw new Error(result?.error ?? 'AI Bridge HTTP ' + response.status);
  }
  return response.json();
}

function createBridgeControls(allowCommands: boolean) {
  const element = document.createElement('section');
  element.className = 'sojourn-ai-bridge';
  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.textContent = 'AI Bridge aktivieren';
  const writeLabel = document.createElement('label');
  const write = document.createElement('input');
  write.type = 'checkbox';
  write.disabled = true;
  writeLabel.append(write, ' Einstellungen / Testbefehle erlauben');
  writeLabel.hidden = !allowCommands;
  const code = document.createElement('input');
  code.type = 'text';
  code.readOnly = true;
  code.hidden = true;
  code.setAttribute('aria-label', 'Lokaler AI-Bridge-Zugriffstoken');
  code.title = 'Nur lokal verwenden. Beim Deaktivieren ungültig.';
  const status = document.createElement('small');
  status.textContent = 'Aus · kein externer Zugriff';
  const siteStatus = document.createElement('small');
  siteStatus.textContent = 'WebMCP · aus';
  element.append(toggle, writeLabel, code, status, siteStatus);

  return { element, toggle, write, code, status, siteStatus };
}

function bridgeReply(job: BridgeRequest, execute: (job: BridgeRequest) => unknown) {
  try {
    return { id: job.id, ok: true, data: execute(job) };
  } catch (error) {
    return {
      id: job.id,
      ok: false,
      data: { error: error instanceof Error ? error.message : String(error) },
    };
  }
}

function registerSiteTools(
  webmcp: ReturnType<typeof createWebMcpBridge>,
  status: HTMLElement,
  current: () => boolean
): void {
  status.textContent = 'WebMCP · prüfe Browser …';
  void webmcp
    .start()
    .then((count) => {
      if (!current()) return;
      status.textContent = count
        ? 'WebMCP · ' + count + ' Site Tools bereit'
        : 'WebMCP · in diesem Browser nicht verfügbar';
    })
    .catch(() => {
      if (current()) status.textContent = 'WebMCP · Registrierung fehlgeschlagen';
    });
}

function updateBridgeControls(
  controls: ReturnType<typeof createBridgeControls>,
  credentials: BridgeCredentials | null,
  allowCommands: boolean,
  integrated: boolean,
  message = integrated
    ? 'Integrierter KI-Planer verbunden'
    : 'Lokal verbunden · Token für lokalen Client'
): void {
  const { toggle, write, code, status } = controls;
  write.checked = false;
  write.disabled = !credentials || !allowCommands || integrated;
  code.value = credentials?.accessToken ?? '';
  code.hidden = !code.value;
  toggle.textContent = credentials ? 'AI Bridge deaktivieren' : 'AI Bridge aktivieren';
  status.textContent = message;
}

function isPlannerCommand(job: BridgeRequest): boolean {
  const action = (job.payload as { action?: unknown } | null)?.action;
  return (
    action === 'begin-ai-planning' ||
    action === 'fail-ai-planning' ||
    action === 'finish-ai-planning' ||
    action === 'submit-ai-fleet'
  );
}

function createBridgeConnection(handler: (job: BridgeRequest) => unknown, allowCommands = true) {
  let credentials: BridgeCredentials | null = null;
  let generation = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let disposed = false;
  let integrated = false;
  let plannerAllowed = false;
  const errors = createBridgeErrorCapture();
  const controls = createBridgeControls(allowCommands);
  const { toggle, write, siteStatus } = controls;
  const webmcp = createWebMcpBridge((kind, payload) => execute({ id: 'webmcp', kind, payload }));

  function execute(job: BridgeRequest): unknown {
    if (!credentials || disposed) throw new Error('AI Bridge disabled');
    if (
      job.kind === 'command' &&
      !(allowCommands && (integrated ? plannerAllowed && isPlannerCommand(job) : write.checked))
    )
      throw new Error(
        integrated
          ? 'Befehl nicht freigegeben'
          : 'Nur Lesezugriff – Schreibzugriff nicht freigegeben'
      );
    const data = handler(job);
    return job.kind === 'diagnostics' ? { ...(data as object), ...errors.read() } : data;
  }

  function stop(message = 'Aus · kein externer Zugriff'): void {
    generation++;
    if (timer !== null) clearTimeout(timer);
    timer = null;
    const token = credentials?.browserToken;
    credentials = null;
    webmcp.stop();
    siteStatus.textContent = 'WebMCP · aus';
    errors.stop();
    integrated = plannerAllowed = false;
    updateBridgeControls(controls, null, allowCommands, false, message);
    if (token) void post('/deactivate', token).catch(() => {});
  }

  async function poll(epoch: number): Promise<void> {
    const token = credentials?.browserToken;
    if (!token || epoch !== generation) return;
    try {
      const job = (await post('/poll', token)) as BridgeRequest | null;
      if (epoch !== generation) return;
      if (job) {
        const reply = bridgeReply(job, execute);
        await post('/reply', token, reply);
      }
    } catch (error) {
      if (epoch === generation)
        stop(error instanceof Error ? error.message : 'Verbindung getrennt');
      return;
    }
    if (epoch === generation) timer = setTimeout(() => void poll(epoch), 250);
  }
  async function activate(forPlanner: boolean): Promise<void> {
    if (credentials) {
      if (forPlanner !== integrated) throw new Error('Manuelle AI Bridge zuerst deaktivieren.');
      return;
    }
    if (disposed || toggle.disabled) throw new Error('AI Bridge wird bereits aktiviert.');
    toggle.disabled = true;
    const epoch = ++generation;
    try {
      const result = (await post('/activate', undefined, {
        integrated: forPlanner,
      })) as BridgeCredentials;
      if (disposed || epoch !== generation) {
        void post('/deactivate', result.browserToken).catch(() => {});
        throw new Error('Bridge-Aktivierung abgebrochen.');
      }
      credentials = result;
      integrated = forPlanner;
      errors.start();
      updateBridgeControls(controls, result, allowCommands, integrated);
      if (!integrated) registerSiteTools(webmcp, siteStatus, () => epoch === generation);
      void poll(epoch);
    } catch (error) {
      stop(error instanceof Error ? error.message : 'Bridge nicht verfügbar');
      throw error;
    } finally {
      toggle.disabled = false;
    }
  }
  return {
    controls,
    activate,
    stop,
    isEnabled: () => credentials !== null,
    plannerToken: () => (integrated ? credentials?.browserToken : undefined),
    allowPlanner: (allowed: boolean) => {
      plannerAllowed = allowed;
    },
    dispose() {
      disposed = true;
      stop();
    },
  };
}

/** One UI-owned, revocable connection. No polling or network traffic while disabled. */
export function createAiBridgeClient(
  handler: (job: BridgeRequest) => unknown,
  allowCommands = true
) {
  const connection = createBridgeConnection(handler, allowCommands);
  const { element, toggle, code } = connection.controls;
  toggle.addEventListener('click', () => {
    if (connection.isEnabled()) connection.stop();
    else void connection.activate(false).catch(() => {});
  });
  code.addEventListener('focus', () => code.select());
  return {
    element,
    isEnabled: connection.isEnabled,
    isIntegrated: () => Boolean(connection.plannerToken()),
    async plannerRequest(action: 'start' | 'status' | 'cancel', data?: unknown) {
      if (action === 'start') {
        if (!allowCommands) throw new Error('Planung nicht freigegeben.');
        await connection.activate(true);
        connection.allowPlanner(true);
      } else if (action === 'cancel') connection.allowPlanner(false);
      const token = connection.plannerToken();
      if (!token) throw new Error('Integrierter KI-Planer nicht verbunden.');
      return post('/planner-' + action, token, data);
    },
    mount(parent: HTMLElement, combat = false) {
      element.classList.toggle('sojourn-ai-bridge--combat', combat);
      parent.append(element);
    },
    destroy() {
      connection.dispose();
      element.remove();
    },
  };
}
