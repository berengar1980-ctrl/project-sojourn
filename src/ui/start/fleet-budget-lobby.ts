import { createTeamInsigniaPickers } from './insignia-picker';
import { createDuelMapSelector } from './duel-lobby';
import {
  fleetBudgetError,
  fleetTeamCost,
  newFleetBudgetDraft,
  prepareBudgetFleet,
} from './fleet-budget-roster';
import { createFleetTeamEditor } from './fleet-budget-team-editor';
import { createFleetBattleController } from './fleet-bridge-battle';
import type { DuelMapKind } from '../../systems/combat/duel-arena-presets';
import type { DuelDraft } from './duel-combatant-setup';
import { createAiBridgeClient, type BridgeRequest } from '../ai-bridge/bridge-client';
import { aiBridgeCatalog } from '../ai-bridge/catalog';
import { createFleetAiPlanning, isAiFleetSubmission } from './fleet-ai-planning';
import {
  applyFleetWeaponTuning,
  dispatchFleetBridgeCommand,
  parseFleetBridgeSetup,
  type WeaponTuning,
} from './fleet-bridge-config';

function createFleetLobbyShell(onBack: () => void, initialBudget: number) {
  const shell = document.createElement('section');
  shell.className = 'harrow-duel harrow-fleet harrow-fleet-budget';
  const title = document.createElement('h1');
  title.textContent = 'FLEET PVP · AI BRIDGE';
  const { mapLabel, mapSelect } = createDuelMapSelector();
  const budgetLabel = document.createElement('label');
  budgetLabel.textContent = 'Budget je Team (CR)';
  const budget = document.createElement('input');
  budget.type = 'number';
  budget.min = '1';
  budget.step = '1';
  budget.value = String(initialBudget);
  budgetLabel.append(budget);
  const options = document.createElement('div');
  options.className = 'harrow-fleet__options';
  const aiLabel = document.createElement('label');
  const aiOpponent = document.createElement('input');
  aiOpponent.type = 'checkbox';
  aiLabel.append(aiOpponent, ' Externe KI als Gegner (Team B)');
  options.append(budgetLabel, mapLabel, aiLabel);
  const actions = document.createElement('div');
  actions.className = 'harrow-duel__actions';
  const back = document.createElement('button');
  back.textContent = 'Zurück zum Hauptmenü';
  back.addEventListener('click', onBack);
  const start = document.createElement('button');
  start.textContent = 'Flottenkampf starten';
  actions.append(back, start);
  const status = document.createElement('p');
  status.setAttribute('role', 'status');
  const experiment = document.createElement('button');
  experiment.textContent = 'Test-Balancing zurücksetzen';
  experiment.hidden = true;
  actions.append(experiment);
  const cards = document.createElement('div');
  cards.className = 'harrow-fleet-budget__teams';
  const insignias = createTeamInsigniaPickers(['Team A · Symbol', 'Team B · Symbol']);
  shell.append(title, options, insignias.element, actions, status, cards);
  return { shell, mapSelect, budget, start, status, cards, experiment, aiOpponent, insignias };
}

function validateFleetLobby(
  ui: ReturnType<typeof createFleetLobbyShell>,
  teams: [DuelDraft[], DuelDraft[]],
  seed: number | null,
  tuning: readonly WeaponTuning[]
): void {
  const error = fleetBudgetError(teams, ui.budget.valueAsNumber);
  ui.start.disabled = error !== null;
  ui.status.textContent = error ?? 'Beide Flotten kampfbereit.';
  ui.experiment.hidden = tuning.length === 0 && seed === null;
  if (tuning.length || seed !== null)
    ui.status.textContent +=
      ' · Experiment: ' + tuning.length + ' Waffenprofile · Seed ' + (seed ?? 'zufällig');
}

function bindFleetLaunch(
  ui: ReturnType<typeof createFleetLobbyShell>,
  launch: () => void,
  restore: () => void
): void {
  ui.start.addEventListener('click', () => {
    try {
      launch();
    } catch (error) {
      ui.status.textContent =
        error instanceof Error ? error.message : 'Flottenkampf konnte nicht gestartet werden.';
      restore();
    }
  });
}

function mountTeamEditors(
  ui: ReturnType<typeof createFleetLobbyShell>,
  teams: [DuelDraft[], DuelDraft[]],
  validate: () => void
) {
  const editors = teams.map((drafts, index) =>
    createFleetTeamEditor(index, drafts, () => ui.budget.valueAsNumber, validate)
  );
  ui.cards.append(...editors.map((editor) => editor.element));
  return editors;
}

function createFleetLobbyHandler(options: {
  ui: ReturnType<typeof createFleetLobbyShell>;
  planning: ReturnType<typeof createFleetAiPlanning>;
  battle: ReturnType<typeof createFleetBattleController>;
  validate(): void;
  applySetup(payload: unknown): void;
  launch(): void;
  getSetup(): unknown;
}) {
  const { ui, planning, battle, validate, applySetup, launch, getSetup } = options;
  function handle(job: BridgeRequest): unknown {
    if (job.kind === 'catalog') return aiBridgeCatalog();
    if (job.kind === 'planning') return planning.read(job.payload);
    if (job.kind === 'command') {
      const action = (job.payload as { action?: unknown } | null)?.action;
      if (
        action === 'begin-ai-planning' ||
        action === 'fail-ai-planning' ||
        isAiFleetSubmission(job.payload)
      ) {
        try {
          if (action === 'begin-ai-planning') {
            const state = planning.begin(job.payload);
            ui.aiOpponent.checked = true;
            return state;
          }
          if (action === 'fail-ai-planning') return planning.fail(job.payload);
          return planning.submit(job.payload);
        } finally {
          validate();
        }
      }
      dispatchFleetBridgeCommand(job.payload, {
        configure: applySetup,
        start: launch,
        pause: battle.pause,
        resume: battle.resume,
        returnToLobby: battle.returnToLobby,
      });
    }
    return {
      ...battle.read(job.kind === 'diagnostics'),
      setup: getSetup(),
      aiPlanning: planning.status(),
    };
  }
  return handle;
}

function bindFleetOptions(
  ui: ReturnType<typeof createFleetLobbyShell>,
  editors: ReturnType<typeof mountTeamEditors>,
  validate: () => void,
  clearPlanning: () => void
): void {
  ui.budget.addEventListener('input', () => {
    editors.forEach((editor) => editor.updateBudget());
    validate();
  });
  ui.mapSelect.addEventListener('change', validate);
  ui.aiOpponent.addEventListener('change', () => {
    clearPlanning();
    validate();
  });
}

export function createBudgetFleetLobby(
  root: HTMLElement,
  onBack: () => void,
  onCombatActiveChange: (active: boolean) => void
): { destroy(): void } {
  const teams: [DuelDraft[], DuelDraft[]] = [[newFleetBudgetDraft()], [newFleetBudgetDraft()]];
  const ui = createFleetLobbyShell(onBack, Math.max(20000000, fleetTeamCost(teams[0])));
  let tuning: readonly WeaponTuning[] = [];
  let seed: number | null = null;
  const getSetup = () => ({
    budget: ui.budget.valueAsNumber,
    map: ui.mapSelect.value,
    teams,
    seed,
    weaponTuning: tuning,
  });
  const validate = () => {
    validateFleetLobby(ui, teams, seed, tuning);
    if (!ui.aiOpponent.checked) return;
    const state = planning.status();
    ui.start.disabled ||= state.status !== 'READY';
    ui.status.textContent += ' · KI: ' + state.status + (state.error ? ' – ' + state.error : '');
  };
  const editors = mountTeamEditors(ui, teams, validate);
  bindFleetOptions(ui, editors, validate, () => planning.clear());
  ui.experiment.addEventListener('click', () => {
    tuning = [];
    seed = null;
    validate();
  });
  const battle = createFleetBattleController(
    root,
    onBack,
    () => bridge.isEnabled(),
    () => {
      bridge.mount(root.querySelector<HTMLElement>('.strategic-combat-shell') ?? root, true);
      onCombatActiveChange(true);
    },
    restoreLobby
  );
  function restoreLobby(): void {
    root.replaceChildren(ui.shell);
    bridge.mount(ui.shell);
    ui.cards.before(bridge.element);
    onCombatActiveChange(false);
    validate();
  }
  const planning = createFleetAiPlanning({
    context: () => ({ budget: ui.budget.valueAsNumber, map: ui.mapSelect.value }),
    active: battle.active,
    experimental: () => tuning.length > 0,
    drafts: () => teams[1],
    configuration: () => ({ teamA: teams[0], seed }),
    replace(drafts) {
      teams[1].splice(0, teams[1].length, ...drafts);
      editors[1]!.render();
      validate();
    },
  });
  function launch(): void {
    const tag = planning.tagForLaunch();
    if (ui.aiOpponent.checked && !tag) throw new Error('Die externe KI ist noch nicht READY.');
    const roster = applyFleetWeaponTuning(
      prepareBudgetFleet(teams, ui.budget.valueAsNumber, ui.insignias.values()),
      tuning
    );
    battle.launch(roster, ui.mapSelect.value as DuelMapKind, seed, tag);
    planning.clear();
  }
  function applySetup(payload: unknown): void {
    if (battle.active()) throw new Error('Return to lobby before changing configuration');
    const staged = parseFleetBridgeSetup(payload);
    planning.clear();
    teams.forEach((current, index) => current.splice(0, current.length, ...staged.teams[index]!));
    ui.budget.value = String(staged.budget);
    ui.mapSelect.value = staged.map;
    seed = staged.seed;
    tuning = staged.weaponTuning;
    editors.forEach((editor) => editor.render());
    validate();
  }
  const bridge = createAiBridgeClient(
    createFleetLobbyHandler({ ui, planning, battle, validate, applySetup, launch, getSetup })
  );
  restoreLobby();
  editors.forEach((editor) => editor.render());
  bindFleetLaunch(ui, launch, restoreLobby);
  return {
    destroy() {
      bridge.destroy();
      battle.destroy();
      ui.shell.remove();
    },
  };
}
