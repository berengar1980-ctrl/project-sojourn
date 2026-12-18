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
import { createFleetPlannerPanel } from './fleet-planner-panel';
import { recommendPlayerFleet } from './fleet-ai-candidates';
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
  const recommend = document.createElement('button');
  recommend.type = 'button';
  recommend.textContent = 'Team A vorschlagen';
  actions.append(back, recommend, start);
  const status = document.createElement('p');
  status.setAttribute('role', 'status');
  const experiment = document.createElement('button');
  experiment.textContent = 'Test-Balancing zurücksetzen';
  experiment.hidden = true;
  actions.append(experiment);
  const cards = document.createElement('div');
  cards.className = 'harrow-fleet-budget__teams';
  const insignias = createTeamInsigniaPickers(['Team A · Symbol', 'Team B · Symbol']);
  const advanced = document.createElement('details');
  const summary = document.createElement('summary');
  summary.textContent = 'AI Bridge · manuelle Entwicklerwerkzeuge';
  advanced.append(summary);
  shell.append(title, options, insignias.element, actions, status, advanced, cards);
  return {
    shell,
    mapSelect,
    budget,
    start,
    recommend,
    status,
    cards,
    experiment,
    aiOpponent,
    advanced,
    insignias,
  };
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
  canBegin(): boolean;
}) {
  const { ui, planning, battle, validate, applySetup, launch, getSetup, canBegin } = options;
  function handle(job: BridgeRequest): unknown {
    if (job.kind === 'catalog') return aiBridgeCatalog();
    if (job.kind === 'planning') return planning.read(job.payload);
    if (job.kind === 'command') {
      const action = (job.payload as { action?: unknown } | null)?.action;
      if (action === 'begin-ai-planning' && !canBegin()) throw new Error('Externe KI deaktiviert');
      if (
        action === 'begin-ai-planning' ||
        action === 'fail-ai-planning' ||
        action === 'finish-ai-planning' ||
        isAiFleetSubmission(job.payload)
      ) {
        try {
          if (action === 'begin-ai-planning') {
            const state = planning.begin(job.payload);
            ui.aiOpponent.checked = true;
            return state;
          }
          if (action === 'fail-ai-planning') return planning.fail(job.payload);
          if (action === 'finish-ai-planning') return planning.finish(job.payload);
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

function updateAiLobby(
  ui: ReturnType<typeof createFleetLobbyShell>,
  planning: ReturnType<typeof createFleetAiPlanning>,
  panel: ReturnType<typeof createFleetPlannerPanel> | undefined,
  active: boolean
) {
  const state = planning.status();
  panel?.sync(ui.aiOpponent.checked, active, state.status, state.optimizing);
  if (!ui.aiOpponent.checked) return;
  ui.start.disabled ||= state.status !== 'READY';
  ui.status.textContent +=
    ' · KI: ' +
    state.status +
    (state.optimizing ? ' (optimiert weiter)' : '') +
    (state.error ? ' – ' + state.error : '');
}

function applyFleetLobbySetup(
  payload: unknown,
  ui: ReturnType<typeof createFleetLobbyShell>,
  teams: [DuelDraft[], DuelDraft[]],
  config: { seed: number | null; tuning: readonly WeaponTuning[] },
  editors: ReturnType<typeof mountTeamEditors>,
  planning: ReturnType<typeof createFleetAiPlanning>,
  battle: ReturnType<typeof createFleetBattleController>,
  validate: () => void
) {
  if (battle.active()) throw new Error('Return to lobby before changing configuration');
  const staged = parseFleetBridgeSetup(payload);
  planning.clear();
  teams.forEach((current, index) => current.splice(0, current.length, ...staged.teams[index]!));
  ui.budget.value = String(staged.budget);
  ui.mapSelect.value = staged.map;
  config.seed = staged.seed;
  config.tuning = staged.weaponTuning;
  editors.forEach((editor) => editor.render());
  validate();
}

function bindPlayerRecommendation(
  ui: ReturnType<typeof createFleetLobbyShell>,
  team: DuelDraft[],
  editor: ReturnType<typeof createFleetTeamEditor>,
  experimental: () => boolean
): void {
  ui.recommend.addEventListener('click', () => {
    if (experimental()) {
      ui.status.textContent = 'Bitte zuerst das Test-Balancing zurücksetzen.';
      return;
    }
    try {
      const drafts = recommendPlayerFleet(
        ui.budget.valueAsNumber,
        ui.mapSelect.value as DuelMapKind
      );
      if (!drafts.length) {
        ui.status.textContent = 'Keine kampffähige Vorauswahl für dieses Budget gefunden.';
        return;
      }
      team.splice(0, team.length, ...drafts);
      editor.render();
      ui.status.textContent += ' · Team A: Empfehlung übernommen (editierbar).';
    } catch (error) {
      ui.status.textContent = error instanceof Error ? error.message : 'Vorauswahl fehlgeschlagen.';
    }
  });
}

export function createBudgetFleetLobby(
  root: HTMLElement,
  onBack: () => void,
  onCombatActiveChange: (active: boolean) => void
): { destroy(): void } {
  const teams: [DuelDraft[], DuelDraft[]] = [[newFleetBudgetDraft()], [newFleetBudgetDraft()]];
  const ui = createFleetLobbyShell(onBack, Math.max(20000000, fleetTeamCost(teams[0])));
  const config = { seed: null as number | null, tuning: [] as readonly WeaponTuning[] };
  const getSetup = () => ({
    budget: ui.budget.valueAsNumber,
    map: ui.mapSelect.value,
    teams,
    seed: config.seed,
    weaponTuning: config.tuning,
  });
  const validate = (): void => {
    validateFleetLobby(ui, teams, config.seed, config.tuning);
    updateAiLobby(ui, planning, plannerPanel, battle.active());
  };
  const editors = mountTeamEditors(ui, teams, validate);
  bindFleetOptions(ui, editors, validate, () => planning.clear());
  ui.experiment.addEventListener('click', () => {
    Object.assign(config, { tuning: [], seed: null });
    validate();
  });
  const battle = createFleetBattleController(
    root,
    onBack,
    () => bridge.isEnabled(),
    () => {
      const parent = root.querySelector<HTMLElement>('.strategic-combat-shell') ?? root;
      bridge.mount(parent, true);
      plannerPanel.mount(parent, true);
      onCombatActiveChange(true);
    },
    restoreLobby
  );
  function restoreLobby(): void {
    root.replaceChildren(ui.shell);
    bridge.mount(ui.advanced);
    plannerPanel.mount(ui.shell);
    ui.cards.before(plannerPanel.element);
    onCombatActiveChange(false);
    validate();
  }
  const planning = createFleetAiPlanning({
    context: () => ({ budget: ui.budget.valueAsNumber, map: ui.mapSelect.value }),
    active: battle.active,
    experimental: () => config.tuning.length > 0,
    drafts: () => teams[1],
    configuration: () => ({ seed: config.seed }),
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
      config.tuning
    );
    battle.launch(roster, ui.mapSelect.value as DuelMapKind, config.seed, tag);
    planning.clear();
    plannerPanel.sync(ui.aiOpponent.checked, true, 'WAITING');
  }
  const applySetup = (payload: unknown) =>
    applyFleetLobbySetup(payload, ui, teams, config, editors, planning, battle, validate);
  const bridge: ReturnType<typeof createAiBridgeClient> = createAiBridgeClient(
    createFleetLobbyHandler({
      ui,
      planning,
      battle,
      validate,
      applySetup,
      launch,
      getSetup,
      canBegin: () => !bridge.isIntegrated() || ui.aiOpponent.checked,
    })
  );
  const plannerPanel = createFleetPlannerPanel(bridge, () => {
    planning.stop();
    validate();
  });
  restoreLobby();
  editors.forEach((editor) => editor.render());
  bindFleetLaunch(ui, launch, restoreLobby);
  bindPlayerRecommendation(ui, teams[0], editors[0]!, () => config.tuning.length > 0);
  return {
    destroy() {
      plannerPanel.destroy();
      bridge.destroy();
      battle.destroy();
      ui.shell.remove();
    },
  };
}
