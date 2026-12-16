import { SHIP_COMPONENT_CATALOG } from '../../data/ships/ship-component-catalog';
import { getPlayerShipDefinitions } from '../../systems/ships';
import { shipPurchasePrice } from '../../systems/ships/ship-ownership-service';
import { playerCard } from './duel-lobby';
import {
  fleetDraftCost,
  fleetTeamCost,
  MAX_BUDGET_FLEET_SIZE,
  newFleetBudgetDraft,
} from './fleet-budget-roster';
import type { DuelDraft } from './duel-combatant-setup';

export const fleetCredits = (amount: number) => amount.toLocaleString('de-DE') + ' CR';

const prices = new Map([
  ...getPlayerShipDefinitions().map((ship) => [ship.id, shipPurchasePrice(ship)] as const),
  ...Object.values(SHIP_COMPONENT_CATALOG)
    .flat()
    .map((item) => [item.id, item.cost] as const),
]);

function button(label: string, handler: () => void): HTMLButtonElement {
  const node = document.createElement('button');
  node.type = 'button';
  node.textContent = label;
  node.addEventListener('click', handler);
  return node;
}

function appendPrices(card: HTMLElement): void {
  for (const option of card.querySelectorAll('option')) {
    const cost = prices.get(option.value);
    if (cost !== undefined) option.textContent += ' · ' + fleetCredits(cost);
  }
}

export function createFleetTeamEditor(
  index: number,
  drafts: DuelDraft[],
  budget: () => number,
  changed: () => void
) {
  const element = document.createElement('section');
  element.className = 'harrow-fleet-budget__team';
  const heading = document.createElement('h2');
  heading.textContent = 'TEAM ' + (index + 1);
  const summary = document.createElement('p');
  const list = document.createElement('div');
  list.className = 'harrow-fleet-budget__list';
  const controls = document.createElement('div');
  controls.className = 'harrow-duel__actions';
  const editor = document.createElement('div');
  let selected = 0;
  const add = button('Schiff hinzufügen', () => {
    if (drafts.length >= MAX_BUDGET_FLEET_SIZE) return;
    drafts.push(newFleetBudgetDraft());
    selected = drafts.length - 1;
    render();
  });
  const remove = button('Schiff entfernen', () => {
    if (drafts.length <= 1) return;
    drafts.splice(selected, 1);
    selected = Math.min(selected, drafts.length - 1);
    render();
  });
  controls.append(add, remove);
  element.append(heading, summary, list, controls, editor);
  const updateBudget = (): void => {
    const used = fleetTeamCost(drafts);
    const remaining = budget() - used;
    summary.textContent =
      drafts.length + '/6 Schiffe · ' + fleetCredits(used) + ' · Rest: ' + fleetCredits(remaining);
    summary.classList.toggle('is-over-budget', !Number.isFinite(remaining) || remaining < 0);
  };
  function render(): void {
    selected = Math.min(selected, drafts.length - 1);
    const card = playerCard(selected, drafts[selected]!, getPlayerShipDefinitions(), render);
    card.querySelector('h2')!.textContent =
      'Schiff ' + (selected + 1) + ' · ' + fleetCredits(fleetDraftCost(drafts[selected]!));
    appendPrices(card);
    editor.replaceChildren(card);
    list.replaceChildren(
      ...drafts.map((draft, i) => {
        const ship = getPlayerShipDefinitions().find((item) => item.id === draft.shipId)!;
        const entry = button(
          i + 1 + '. ' + ship.name + ' · ' + fleetCredits(fleetDraftCost(draft)),
          () => {
            selected = i;
            render();
          }
        );
        entry.setAttribute('aria-pressed', String(i === selected));
        return entry;
      })
    );
    add.disabled = drafts.length >= MAX_BUDGET_FLEET_SIZE;
    remove.disabled = drafts.length <= 1;
    updateBudget();
    changed();
  }
  // Existing duel cards initialize unspecified compatible weapon slots when rendered.
  return { element, render, updateBudget };
}
