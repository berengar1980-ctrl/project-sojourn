import { createDuelMapSelector } from './duel-lobby';
import {
  fleetBudgetError,
  fleetTeamCost,
  newFleetBudgetDraft,
  prepareBudgetFleet,
} from './fleet-budget-roster';
import { createFleetTeamEditor } from './fleet-budget-team-editor';
import { launchBudgetFleet } from './fleet-budget-session';
import type { DuelMapKind } from '../../systems/combat/duel-arena-presets';
import type { DuelDraft } from './duel-combatant-setup';

export function createBudgetFleetLobby(
  root: HTMLElement,
  onBack: () => void,
  onCombatActiveChange: (active: boolean) => void,
  onLab: () => void
): { destroy(): void } {
  const teams: [DuelDraft[], DuelDraft[]] = [[newFleetBudgetDraft()], [newFleetBudgetDraft()]];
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
  budget.value = String(Math.max(20000000, fleetTeamCost(teams[0])));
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
  const readBudget = () => budget.valueAsNumber;
  const validate = (): void => {
    const error = fleetBudgetError(teams, readBudget());
    start.disabled = error !== null;
    status.textContent = error ?? 'Beide Flotten kampfbereit.';
  };
  const editors = teams.map((drafts, index) =>
    createFleetTeamEditor(index, drafts, readBudget, validate)
  );
  const cards = document.createElement('div');
  cards.className = 'harrow-fleet-budget__teams';
  cards.append(...editors.map((editor) => editor.element));
  shell.append(title, options, actions, status, cards);
  root.replaceChildren(shell);
  editors.forEach((editor) => editor.render());
  budget.addEventListener('input', () => {
    editors.forEach((editor) => editor.updateBudget());
    validate();
  });
  let session: ReturnType<typeof launchBudgetFleet> | null = null;
  start.addEventListener('click', () => {
    if (session) return;
    validate();
    if (start.disabled) return;
    try {
      const roster = prepareBudgetFleet(teams, readBudget());
      session = launchBudgetFleet(
        root,
        roster,
        mapSelect.value as DuelMapKind,
        () => {
          session?.destroy();
          session = null;
          root.replaceChildren(shell);
          onCombatActiveChange(false);
        },
        onBack
      );
      onCombatActiveChange(true);
    } catch (error) {
      status.textContent =
        error instanceof Error ? error.message : 'Flottenkampf konnte nicht gestartet werden.';
      root.replaceChildren(shell);
      onCombatActiveChange(false);
    }
  });
  return {
    destroy() {
      session?.destroy();
      shell.remove();
    },
  };
}
