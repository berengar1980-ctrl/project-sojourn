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
import {
  applyFleetWeaponTuning,
  dispatchFleetBridgeCommand,
  parseFleetBridgeSetup,
  type WeaponTuning,
} from './fleet-bridge-config';

function createFleetLobbyShell(onBack: () => void, onLab: () => void, initialBudget: number) {
  const shell = document.createElement('section');
  shell.className = 'harrow-duel harrow-fleet harrow-fleet-budget';
  const title = document.createElement('h1');
  title.textContent = 'FLEET COMBAT';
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
  options.append(budgetLabel, mapLabel);
  const actions = document.createElement('div');
  actions.className = 'harrow-duel__actions';
  const back = document.createElement('button');
  back.textContent = 'Zurück zum Hauptmenü';
  back.addEventListener('click', onBack);
  const lab = document.createElement('button');
  lab.textContent = 'Kampagnen-Testlabor';
  lab.addEventListener('click', onLab);
  const start = document.createElement('button');
  start.textContent = 'Flottenkampf starten';
  actions.append(back, lab, start);
  const status = document.createElement('p');
  status.setAttribute('role', 'status');
  const experiment = document.createElement('button');
  experiment.textContent = 'Test-Balancing zurücksetzen';
  experiment.hidden = true;
  actions.append(experiment);
  const cards = document.createElement('div');
  cards.className = 'harrow-fleet-budget__teams';
  shell.append(title, options, actions, status, cards);
  return { shell, mapSelect, budget, start, status, cards, experiment };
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

export function createBudgetFleetLobby(
  root: HTMLElement,
  onBack: () => void,
  onCombatActiveChange: (active: boolean) => void,
  onLab: () => void
): { destroy(): void } {
  const teams: [DuelDraft[], DuelDraft[]] = [[newFleetBudgetDraft()], [newFleetBudgetDraft()]];
  const ui = createFleetLobbyShell(onBack, onLab, Math.max(20000000, fleetTeamCost(teams[0])));
  let tuning: readonly WeaponTuning[] = [];
  let seed: number | null = null;
  const readBudget = () => ui.budget.valueAsNumber;
  const getSetup = () => ({
    budget: readBudget(),
    map: ui.mapSelect.value,
    teams,
    seed,
    weaponTuning: tuning,
  });
  const validate = () => validateFleetLobby(ui, teams, seed, tuning);
  const editors = teams.map((drafts, index) =>
    createFleetTeamEditor(index, drafts, readBudget, validate)
  );
  ui.cards.append(...editors.map((editor) => editor.element));
  const redrawBudget = (): void => {
    editors.forEach((editor) => editor.updateBudget());
    validate();
  };
  ui.budget.addEventListener('input', redrawBudget);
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
  }
  function launch(): void {
    const roster = applyFleetWeaponTuning(prepareBudgetFleet(teams, readBudget()), tuning);
    battle.launch(roster, ui.mapSelect.value as DuelMapKind, seed);
  }
  function applySetup(payload: unknown): void {
    if (battle.active()) throw new Error('Return to lobby before changing configuration');
    const staged = parseFleetBridgeSetup(payload);
    teams.forEach((current, index) => current.splice(0, current.length, ...staged.teams[index]!));
    ui.budget.value = String(staged.budget);
    ui.mapSelect.value = staged.map;
    seed = staged.seed;
    tuning = staged.weaponTuning;
    editors.forEach((editor) => editor.render());
    validate();
  }
  function handle(job: BridgeRequest): unknown {
    if (job.kind === 'catalog') return aiBridgeCatalog();
    if (job.kind === 'command') {
      dispatchFleetBridgeCommand(job.payload, {
        configure: applySetup,
        start: launch,
        pause: battle.pause,
        resume: battle.resume,
        returnToLobby: battle.returnToLobby,
      });
    }
    return { ...battle.read(job.kind === 'diagnostics'), setup: getSetup() };
  }
  const bridge = createAiBridgeClient(handle);
  restoreLobby();
  editors.forEach((editor) => editor.render());
  ui.start.addEventListener('click', () => {
    try {
      launch();
    } catch (error) {
      ui.status.textContent =
        error instanceof Error ? error.message : 'Flottenkampf konnte nicht gestartet werden.';
      restoreLobby();
    }
  });
  return {
    destroy() {
      bridge.destroy();
      battle.destroy();
      ui.shell.remove();
    },
  };
}
