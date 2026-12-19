import type { createAiBridgeClient } from '../ai-bridge/bridge-client';
import { aiRequestConfig } from '../settings/ollama-settings';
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

function disposePlanner(element: HTMLElement, timer: ReturnType<typeof setTimeout> | undefined) {
  clearTimeout(timer);
  element.remove();
}

function updateCancelLabel(button: HTMLButtonElement, optimizing: boolean) {
  button.textContent = optimizing ? 'Optimierung beenden' : 'Abbrechen';
}

function showStarting(ui: ReturnType<typeof createControls>) {
  ui.details.open = true;
  ui.log.textContent = '';
  ui.status.textContent = 'Starte KI-Planer …';
}

function mountPlanner(element: HTMLElement, parent: HTMLElement, combat: boolean) {
  element.classList.toggle('sojourn-planner--combat', combat);
  parent.append(element);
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
  let optimizing = false;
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
      else if (!active && (state === 'PLANNING' || state === 'READY')) clearPlanning();
    } catch (error) {
      if (current === epoch) failed(error);
    }
  }
  async function cancel() {
    if (!busy || pending) return;
    if (!active && state === 'READY' && optimizing) {
      clearPlanning();
      ui.status.textContent = 'Optimierung beendet – Flotte bereit';
      return;
    }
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
    showStarting(ui);
    try {
      const result = (await bridge.plannerRequest('start', aiRequestConfig())) as PlannerStatus;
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
    mount: (parent: HTMLElement, combat = false) => mountPlanner(ui.element, parent, combat),
    sync(on: boolean, combat: boolean, phase: FleetAiStatus, refining = false) {
      const invalid = state !== 'WAITING' && phase === 'WAITING' && !combat;
      enabled = on;
      active = combat;
      state = phase;
      optimizing = refining;
      updateCancelLabel(ui.cancel, optimizing);
      if (!enabled || invalid) void cancel();
      buttons();
    },
    destroy() {
      epoch++;
      disposePlanner(ui.element, timer);
    },
  };
}
