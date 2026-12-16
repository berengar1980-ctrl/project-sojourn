import { createBridgeErrorCapture } from './bridge-error-capture';

type BridgeKind = 'state' | 'catalog' | 'diagnostics' | 'command';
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
  if (!response.ok) throw new Error('AI Bridge HTTP ' + response.status);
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
  element.append(toggle, writeLabel, code, status);

  return { element, toggle, write, code, status };
}

/** One UI-owned, revocable connection. No polling or network traffic while disabled. */
export function createAiBridgeClient(
  handler: (job: BridgeRequest) => unknown,
  allowCommands = true
) {
  let credentials: BridgeCredentials | null = null;
  let generation = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let disposed = false;
  const errors = createBridgeErrorCapture();
  const { element, toggle, write, code, status } = createBridgeControls(allowCommands);

  function stop(message = 'Aus · kein externer Zugriff'): void {
    generation++;
    if (timer !== null) clearTimeout(timer);
    timer = null;
    const token = credentials?.browserToken;
    credentials = null;
    errors.stop();
    write.checked = false;
    write.disabled = true;
    code.value = '';
    code.hidden = true;
    toggle.textContent = 'AI Bridge aktivieren';
    status.textContent = message;
    if (token) void post('/deactivate', token).catch(() => {});
  }

  async function poll(epoch: number): Promise<void> {
    const token = credentials?.browserToken;
    if (!token || epoch !== generation) return;
    try {
      const job = (await post('/poll', token)) as BridgeRequest | null;
      if (epoch !== generation) return;
      if (job) {
        let reply: unknown;
        try {
          if (job.kind === 'command' && (!allowCommands || !write.checked))
            throw new Error('Nur Lesezugriff freigegeben');
          const data = handler(job);
          reply = {
            id: job.id,
            ok: true,
            data: job.kind === 'diagnostics' ? { ...(data as object), ...errors.read() } : data,
          };
        } catch (error) {
          reply = {
            id: job.id,
            ok: false,
            data: { error: error instanceof Error ? error.message : String(error) },
          };
        }
        await post('/reply', token, reply);
      }
    } catch (error) {
      if (epoch === generation)
        stop(error instanceof Error ? error.message : 'Verbindung getrennt');
      return;
    }
    if (epoch === generation) timer = setTimeout(() => void poll(epoch), 250);
  }
  toggle.addEventListener('click', async () => {
    if (credentials) {
      stop();
      return;
    }
    toggle.disabled = true;
    const epoch = ++generation;
    try {
      const result = (await post('/activate')) as BridgeCredentials;
      if (disposed || epoch !== generation) {
        void post('/deactivate', result.browserToken).catch(() => {});
        return;
      }
      credentials = result;
      errors.start();
      code.value = result.accessToken;
      code.hidden = false;
      write.disabled = !allowCommands;
      toggle.textContent = 'AI Bridge deaktivieren';
      status.textContent = 'Lokal verbunden · Token für lokalen Client';
      void poll(epoch);
    } catch (error) {
      stop(error instanceof Error ? error.message : 'Bridge nicht verfügbar');
    } finally {
      toggle.disabled = false;
    }
  });
  code.addEventListener('focus', () => code.select());
  return {
    element,
    isEnabled: () => credentials !== null,
    mount(parent: HTMLElement, combat = false) {
      element.classList.toggle('sojourn-ai-bridge--combat', combat);
      parent.append(element);
    },
    destroy() {
      disposed = true;
      stop();
      element.remove();
    },
  };
}
