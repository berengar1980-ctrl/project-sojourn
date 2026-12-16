import { createBudgetFleetLobby } from './fleet-budget-lobby';
import { createDuelLobby } from './duel-lobby';
import { createFleetTestLobby, type LaunchFleetField } from './fleet-test-lobby';

/** Only the test UI is shared. The existing 1vs1 runtime stays untouched. */
export function createCombatTestTabs(
  root: HTMLElement,
  onBack: () => void,
  launch: LaunchFleetField,
  onCombatActiveChange: (active: boolean) => void = () => {}
): { destroy(): void } {
  const container = document.createElement('div');
  container.className = 'harrow-combat-tests';
  const tabs = document.createElement('nav');
  tabs.className = 'harrow-combat-tabs';
  tabs.setAttribute('aria-label', 'Kampf-Testmodus');
  const duelTab = document.createElement('button');
  duelTab.textContent = '1vs1 · PvP';
  const fleetTab = document.createElement('button');
  fleetTab.textContent = 'FleetCombat · Test';
  const aiTab = document.createElement('button');
  aiTab.textContent = 'Fleet PvP · AI Bridge';
  const content = document.createElement('div');
  content.className = 'harrow-combat-tabs__content';
  tabs.append(duelTab, fleetTab, aiTab);
  container.append(tabs, content);
  root.replaceChildren(container);
  let current: { destroy(): void } | null = null;
  const setCombatActive = (active: boolean): void => {
    container.classList.toggle('is-combat-active', active);
    tabs.hidden = active;
    onCombatActiveChange(active);
  };
  const show = (mode: 'duel' | 'fleet' | 'ai'): void => {
    setCombatActive(false);
    current?.destroy();
    duelTab.setAttribute('aria-current', mode === 'duel' ? 'page' : 'false');
    fleetTab.setAttribute('aria-current', mode === 'fleet' ? 'page' : 'false');
    aiTab.setAttribute('aria-current', mode === 'ai' ? 'page' : 'false');
    current =
      mode === 'duel'
        ? createDuelLobby(content, onBack, setCombatActive)
        : mode === 'fleet'
          ? createFleetTestLobby(content, onBack, setCombatActive, launch)
          : createBudgetFleetLobby(content, onBack, setCombatActive);
  };
  duelTab.addEventListener('click', () => show('duel'));
  fleetTab.addEventListener('click', () => show('fleet'));
  aiTab.addEventListener('click', () => show('ai'));
  show('duel');
  return {
    destroy() {
      current?.destroy();
      setCombatActive(false);
      container.remove();
    },
  };
}
