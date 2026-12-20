import { boardingMaps, boardingWreckDecks } from '../../data/boarding/boarding-maps';
import { DUEL_MAPS } from '../../systems/combat/duel-arena-presets';

export function createLabel(text: string, control: HTMLElement): HTMLLabelElement {
  const label = document.createElement('label');
  label.textContent = text;
  label.append(control);
  return label;
}

export function createDuelMapSelector(): {
  mapLabel: HTMLLabelElement;
  mapSelect: HTMLSelectElement;
} {
  const mapLabel = document.createElement('label');
  mapLabel.textContent = 'Kampfkarte';
  const mapSelect = document.createElement('select');
  for (const map of DUEL_MAPS) {
    const option = document.createElement('option');
    option.value = map.id;
    option.textContent = map.title;
    mapSelect.append(option);
  }
  mapSelect.value = 'asteroid_field';
  mapLabel.append(mapSelect);
  // A change of battlefield must never change ship durability. All five maps
  // use the exact same loadout, start shields, hull and combat damage rules.
  return { mapLabel, mapSelect };
}

function duelModeTabs(space: HTMLElement, boarding: HTMLElement) {
  const tabs = document.createElement('nav');
  tabs.className = 'harrow-combat-tabs duel-mode-tabs';
  tabs.setAttribute('aria-label', '1vs1 Spielmodus');
  const spaceTab = document.createElement('button');
  spaceTab.textContent = 'Raumkampf';
  const boardingTab = document.createElement('button');
  boardingTab.textContent = 'Enterkampf';
  const show = (isBoarding: boolean) => {
    space.hidden = isBoarding;
    boarding.hidden = !isBoarding;
    spaceTab.setAttribute('aria-current', isBoarding ? 'false' : 'page');
    boardingTab.setAttribute('aria-current', isBoarding ? 'page' : 'false');
  };
  spaceTab.addEventListener('click', () => show(false));
  boardingTab.addEventListener('click', () => show(true));
  tabs.append(spaceTab, boardingTab);
  show(false);
  return tabs;
}

export function createDuelLobbyShell(onBack: () => void) {
  const { mapLabel, mapSelect } = createDuelMapSelector();
  const boardingMapSelect = document.createElement('select');
  boardingMapSelect.append(new Option('Zufall (alle 13 Karten)', ''));
  for (const map of [...boardingMaps, ...boardingWreckDecks]) {
    boardingMapSelect.append(new Option(map.name, map.id));
  }
  const boardingRoleSelect = document.createElement('select');
  boardingRoleSelect.append(
    new Option('Angreifer', 'attacker'),
    new Option('Verteidiger', 'defender')
  );
  const shell = document.createElement('section');
  shell.className = 'harrow-duel';
  const title = document.createElement('h1');
  title.textContent = 'HARROWDRIFT · LOKALES DUELL';
  const back = document.createElement('button');
  back.textContent = 'Zurück zum Hauptmenü';
  back.addEventListener('click', onBack);
  const space = document.createElement('section');
  const boardingPane = document.createElement('section');
  const cards = document.createElement('div');
  cards.className = 'harrow-duel__cards';
  const boardingCards = document.createElement('div');
  boardingCards.className = 'harrow-duel__cards';
  const actions = document.createElement('div');
  actions.className = 'harrow-duel__actions';
  const fight = document.createElement('button');
  fight.textContent = 'Duell starten';
  actions.append(fight);
  const boardingActions = document.createElement('div');
  boardingActions.className = 'harrow-duel__actions';
  const boarding = document.createElement('button');
  boarding.textContent = 'Enterkampf starten';
  boardingActions.append(boarding);
  const note = document.createElement('p');
  note.className = 'duel-boarding-note';
  note.textContent =
    'Beide Trupps ausrüsten · Spieler 1 gegen KI · S = Schaden, RD = Rüstungsdurchdringung';
  space.append(mapLabel, actions, cards);
  boardingPane.append(
    note,
    createLabel('Enterkampf-Karte', boardingMapSelect),
    createLabel('Enterkampf-Rolle (Spieler 1)', boardingRoleSelect),
    boardingActions,
    boardingCards
  );
  shell.append(title, back, duelModeTabs(space, boardingPane), space, boardingPane);
  return {
    shell,
    cards,
    boardingCards,
    fight,
    boarding,
    mapSelect,
    boardingMapSelect,
    boardingRoleSelect,
  };
}
