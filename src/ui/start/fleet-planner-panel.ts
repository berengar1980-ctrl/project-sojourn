import type { createAiBridgeClient } from '../ai-bridge/bridge-client';
import { ollamaRequestConfig } from '../settings/ollama-settings';
import type { FleetAiStatus } from './fleet-ai-planning';

interface PlannerStatus {
  phase: 'idle' | 'running' | 'finished' | 'error' | 'cancelled';
  busy: boolean;
  elapsedSeconds: number;
  lines: string[];
}

function createControls() {
  const element = document.createElement('section');
  element.className = 'sojourn-ai-bridge sojourn-planner';
  element.innerHTML = `
    <button type="button" data-plan>KI-Flotte planen</button>
    <button type="button" data-cancel-plan>Abbrechen</button>
    <details>
      <summary>KI-Konsole</summary>
      <small role="status" data-planner-status>Bereit</small>
      <pre data-planner-log style="max-height: 220px; overflow: auto; white-space: pre-wrap; overflow-wrap: anywhere"></pre>
    </details>
  `;
  return {
    element,
    plan: element.querySelector<HTMLButtonElement>('[data-plan]')!,
    cancel: element.querySelector<HTMLButtonElement>('[data-cancel-plan]')!,
    details: element.querySelector<HTMLDetailsElement>('details')!,
    status: element.querySelector<HTMLElement>('[data-planner-status]')!,
    log: element.querySelector<HTMLElement>('[data-planner-log]')!,
  };
}

function renderProcessStatus(ui: ReturnType<typeof createControls>, result: PlannerStatus) {
  ui.status.textContent = result.phase + ' · ' + result.elapsedSeconds + ' s';
  const text = result.lines.join('\n');
  if (ui.log.textContent !== text) {
    ui.log.textContent = text;
    ui.log.scrollTop = ui.log.scrollHeight;
  }
}

function updatePlannerButtons(
  ui: ReturnType<typeof createControls>,
  enabled: boolean,
  active: boolean,
  busy: boolean,
  pending: boolean,
  state: FleetAiStatus
) {
  ui.element.hidden = !enabled && !busy;
  ui.plan.disabled = !enabled || active || busy || pending || state === 'PLANNING';
  ui.cancel.disabled = !busy || pending;
}

export function createFleetPlannerPanel(
  bridge: ReturnType<typeof createAiBridgeClient>,
  clearPlanning: () => void
) {
  const ui = createControls();
  let enabled = false;
  let active = false;
  let busy = false;
  let pending = false;
  let epoch = 0;
  let state: FleetAiStatus = 'WAITING';
  let timer: ReturnType<typeof setTimeout> | undefined;
  const buttons = () => updatePlannerButtons(ui, enabled, active, busy, pending, state);
  function show(result: PlannerStatus) {
    busy = result.busy;
    renderProcessStatus(ui, result);
    buttons();
  }
  function failed(error: unknown) {
    busy = false;
    ui.status.textContent = String(error);
    if (!active) clearPlanning();
    buttons();
  }
  async function poll(current: number) {
    if (current !== epoch) return;
    try {
      const result = (await bridge.plannerRequest('status')) as PlannerStatus;
      if (current !== epoch) return;
      show(result);
      if (result.busy) timer = setTimeout(() => void poll(current), 1000);
      else if (!active && (state === 'PLANNING' || (state === 'READY' && result.phase === 'error')))
        clearPlanning();
    } catch (error) {
      if (current === epoch) failed(error);
    }
  }
  async function cancel() {
    if (!busy || pending) return;
    const current = ++epoch;
    clearTimeout(timer);
    pending = true;
    buttons();
    if (!active) clearPlanning();
    try {
      show((await bridge.plannerRequest('cancel')) as PlannerStatus);
      void poll(current);
    } catch (error) {
      failed(error);
    } finally {
      pending = false;
      buttons();
    }
  }
  ui.plan.addEventListener('click', async () => {
    const current = ++epoch;
    pending = true;
    busy = true;
    clearPlanning();
    buttons();
    ui.details.open = true;
    ui.log.textContent = '';
    ui.status.textContent = 'Starte KI-Planer …';
    try {
      const result = (await bridge.plannerRequest('start', ollamaRequestConfig())) as PlannerStatus;
      if (current !== epoch) return;
      show(result);
      void poll(current);
    } catch (error) {
      if (current === epoch) failed(error);
    } finally {
      pending = false;
      buttons();
      if (current === epoch && !enabled) void cancel();
    }
  });
  ui.cancel.addEventListener('click', () => void cancel());
  buttons();
  return {
    element: ui.element,
    mount(parent: HTMLElement, combat = false) {
      ui.element.classList.toggle('sojourn-planner--combat', combat);
      parent.append(ui.element);
    },
    sync(nextEnabled: boolean, nextActive: boolean, nextState: FleetAiStatus) {
      const invalid = state !== 'WAITING' && nextState === 'WAITING' && !nextActive;
      enabled = nextEnabled;
      active = nextActive;
      state = nextState;
      if (!enabled || invalid) void cancel();
      buttons();
    },
    destroy() {
      epoch++;
      clearTimeout(timer);
      ui.element.remove();
    },
  };
}
