export interface OllamaSettings {
  host: string;
  port: number;
  model: string;
}

export const DEFAULT_OLLAMA_SETTINGS: OllamaSettings = {
  host: '192.168.178.51',
  port: 11434,
  model: 'qwen3:8b',
};
const KEY = 'sojourn.ollama.settings.v1';
const PROVIDER_KEY = 'sojourn.ai.provider.v1';
const GROQ_MODEL_KEY = 'sojourn.groq.model.v1';
const DEFAULT_GROQ_MODEL = 'openai/gpt-oss-120b';

function readProvider() {
  try {
    return localStorage.getItem(PROVIDER_KEY) === 'groq' ? 'groq' : 'ollama';
  } catch {
    return 'ollama';
  }
}

function readGroqModel() {
  try {
    return localStorage.getItem(GROQ_MODEL_KEY) === 'openai/gpt-oss-20b'
      ? 'openai/gpt-oss-20b'
      : DEFAULT_GROQ_MODEL;
  } catch {
    return DEFAULT_GROQ_MODEL;
  }
}

function validSettings(value: unknown): value is OllamaSettings {
  const data = value as Partial<OllamaSettings> | null;
  return Boolean(
    data &&
    typeof data.host === 'string' &&
    /^(localhost|\d{1,3}(\.\d{1,3}){3})$/.test(data.host) &&
    Number.isInteger(data.port) &&
    data.port! >= 1 &&
    data.port! <= 65535 &&
    (data.model === 'qwen3:4b' || data.model === 'qwen3:8b')
  );
}

export function readOllamaSettings(): OllamaSettings {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (validSettings(value)) return value;
  } catch {
    // A blocked or malformed browser store must not prevent starting the game.
  }
  return { ...DEFAULT_OLLAMA_SETTINGS };
}

export function ollamaRequestConfig(settings = readOllamaSettings()) {
  if (!validSettings(settings)) throw new Error('Ungültige Ollama-Einstellungen.');
  return { ollama: 'http://' + settings.host + ':' + settings.port, model: settings.model };
}

export function aiRequestConfig() {
  return readProvider() === 'groq'
    ? { provider: 'groq', model: readGroqModel() }
    : { provider: 'ollama', ...ollamaRequestConfig() };
}

export async function postAiLocal(path: string, data?: unknown, token?: string) {
  const response = await fetch('/__sojourn/ai/' + path, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
    },
    body: JSON.stringify(data ?? {}),
    cache: 'no-store',
    signal: AbortSignal.timeout(15000),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || result === null)
    throw new Error(
      result?.error ?? 'Lokaler KI-Dienst nicht verfügbar (HTTP ' + response.status + ')'
    );
  return result;
}

export function createOllamaSettings() {
  const section = document.createElement('section');
  section.className = 'settings-menu__section';
  section.dataset.settingsView = 'ai';
  section.innerHTML = `
    <div class="settings-menu__section-title"><strong>KI-ANBIETER</strong></div>
    <label>Anbieter
      <select data-ai-provider>
        <option value="ollama">Ollama (lokal)</option>
        <option value="groq">Groq (Cloud)</option>
      </select>
    </label>
    <div data-ollama-fields>
    <label>IP / Host <input data-ollama-host type="text" spellcheck="false" /></label>
    <label>Port <input data-ollama-port type="number" min="1" max="65535" step="1" /></label>
    <label>Modell
      <select data-ollama-model>
        <option value="qwen3:8b">Qwen3 8B</option>
        <option value="qwen3:4b">Qwen3 4B</option>
      </select>
    </label>
    </div>
    <div data-groq-fields hidden>
      <label>Modell
        <select data-groq-model>
          <option value="openai/gpt-oss-120b">GPT-OSS 120B</option>
          <option value="openai/gpt-oss-20b">GPT-OSS 20B</option>
        </select>
      </label>
      <label>API-Key <input data-groq-key type="password" autocomplete="off" spellcheck="false" placeholder="gsk_…" /></label>
      <button type="button" data-groq-clear>API-Key vergessen</button>
      <small>Groq verarbeitet Flottendaten online. Der Key bleibt nur im laufenden lokalen Server (nach Neustart erneut eingeben). Ein kostenpflichtiger Groq-Tarif kann Kosten verursachen.</small>
    </div>
    <button type="button" data-ollama-save>Speichern</button>
    <button type="button" data-ollama-test>Verbindung testen / Modelle ermitteln</button>
    <small role="status" data-ollama-result></small>
    <small>Ollama benötigt den lokalen KI-Rechner, Groq eine Internetverbindung. Der Planer benötigt Node.js 22.13+.</small>
  `;
  const host = section.querySelector<HTMLInputElement>('[data-ollama-host]')!;
  const port = section.querySelector<HTMLInputElement>('[data-ollama-port]')!;
  const model = section.querySelector<HTMLSelectElement>('[data-ollama-model]')!;
  const save = section.querySelector<HTMLButtonElement>('[data-ollama-save]')!;
  const test = section.querySelector<HTMLButtonElement>('[data-ollama-test]')!;
  const status = section.querySelector<HTMLElement>('[data-ollama-result]')!;
  const initial = readOllamaSettings();
  host.value = initial.host;
  port.value = String(initial.port);
  model.value = initial.model;
  function current(): OllamaSettings {
    const value = { host: host.value.trim(), port: port.valueAsNumber, model: model.value };
    if (!validSettings(value)) throw new Error('Bitte eine lokale IP, Port und Modell eingeben.');
    return value;
  }
  bindProviderControls(section, { host, port, model, save, test, status }, current);
  return section;
}

function bindProviderControls(
  section: HTMLElement,
  ui: {
    host: HTMLInputElement;
    port: HTMLInputElement;
    model: HTMLSelectElement;
    save: HTMLButtonElement;
    test: HTMLButtonElement;
    status: HTMLElement;
  },
  current: () => OllamaSettings
) {
  const { save, test, status, model } = ui;
  const provider = section.querySelector<HTMLSelectElement>('[data-ai-provider]')!;
  const groqModel = section.querySelector<HTMLSelectElement>('[data-groq-model]')!;
  const key = section.querySelector<HTMLInputElement>('[data-groq-key]')!;
  const clear = section.querySelector<HTMLButtonElement>('[data-groq-clear]')!;
  const localFields = section.querySelector<HTMLElement>('[data-ollama-fields]')!;
  const groqFields = section.querySelector<HTMLElement>('[data-groq-fields]')!;
  provider.value = readProvider();
  groqModel.value = readGroqModel();
  function showFields() {
    localFields.hidden = provider.value === 'groq';
    groqFields.hidden = provider.value !== 'groq';
    key.value = '';
  }
  showFields();
  provider.addEventListener('change', showFields);
  async function groq(path: string) {
    const result = await postAiLocal(path, {
      provider: 'groq',
      model: groqModel.value,
      ...(key.value.trim() ? { apiKey: key.value.trim() } : {}),
    });
    key.value = '';
    return result;
  }
  save.addEventListener('click', async () => {
    save.disabled = true;
    try {
      if (provider.value === 'groq') {
        const result = await groq('groq-settings');
        if (!result.hasKey) throw new Error('Bitte Groq API-Key eingeben.');
        localStorage.setItem(GROQ_MODEL_KEY, groqModel.value);
      } else localStorage.setItem(KEY, JSON.stringify(current()));
      localStorage.setItem(PROVIDER_KEY, provider.value);
      status.textContent = 'KI-Einstellungen gespeichert.';
    } catch (error) {
      status.textContent = String(error);
    } finally {
      save.disabled = false;
    }
  });
  clear.addEventListener('click', async () => {
    try {
      await postAiLocal('groq-settings', { clear: true });
      key.value = '';
      status.textContent = 'Groq API-Key entfernt.';
    } catch (error) {
      status.textContent = String(error);
    }
  });
  test.addEventListener('click', async () => {
    test.disabled = true;
    status.textContent = 'Prüfe Verbindung …';
    try {
      const isGroq = provider.value === 'groq';
      const result = isGroq
        ? await groq('groq-models')
        : await postAiLocal('ollama-models', ollamaRequestConfig(current()));
      const installed = result.models.join(', ') || 'keine unterstützten Modelle';
      status.textContent =
        'Verbunden · ' +
        installed +
        (result.models.includes(isGroq ? groqModel.value : model.value)
          ? ' · gewähltes Modell bereit'
          : ' · Modell fehlt');
    } catch (error) {
      status.textContent = String(error);
    } finally {
      test.disabled = false;
    }
  });
}

export function bindSettingsTabs(root: HTMLElement): void {
  const buttons = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-settings-tab]'));
  const views = Array.from(root.querySelectorAll<HTMLElement>('[data-settings-view]'));
  function select(tab: string) {
    for (const button of buttons) {
      const selected = button.dataset.settingsTab === tab;
      button.classList.toggle('is-active', selected);
      button.setAttribute('aria-pressed', String(selected));
    }
    for (const view of views) view.hidden = view.dataset.settingsView !== tab;
  }
  for (const button of buttons)
    button.addEventListener('click', () => select(button.dataset.settingsTab!));
  select('audio');
}
