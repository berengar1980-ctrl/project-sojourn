import { createTeamInsigniaPickers } from './insignia-picker';
import { DEFAULT_TEAMS, validateTeamInsignias, type ShipInsignia } from '../../core/ship-insignia';
import {
  shipMineSlots,
  shipModuleTierLimit,
  isShipUpgradeStage,
} from '../../data/ships/ship-upgrade-rules';
import { getShipComponent } from '../../systems/ships/ship-component-service';
import { recordPerformance } from '../../core/performance-diagnostics';
import {
  createDefaultDuelDrafts,
  duelCombatant,
  duelInstalledComponents,
  duelShip,
  type DuelDraft,
} from './duel-combatant-setup';
import { calculateShipModeEnergy } from '../../systems/ships/ship-component-service';
import type { ShipComponentType } from '../../core/ship-types';
import { buildDuelWeaponSections } from './duel-weapon-cards';
import {
  getPlayerShipDefinitions,
  getShipDefinition,
  type ShipDefinition,
} from '../../systems/ships';
import { createStrategicCombatService } from '../../systems/combat';
import { crewDefinitions } from '../../data/crew/crew-definitions';
import {
  createGameAudioService,
  updateCombatShipAudio,
} from '../../systems/audio/game-audio-service';
import { createSettingsMenu } from '../settings/settings-menu';

import { SHIP_MINE_CATALOG } from '../../data/combat/ship-mines';
import { MINES_PER_SLOT } from '../../systems/combat/combat-loadout-mounts';
import { SHIP_COMPONENT_CATALOG } from '../../data/ships/ship-component-catalog';
import { createFleetNativeCombatPanel } from '../combat/fleet-native-combat-panel';
import { createBoardingTacticalPanel } from '../boarding/boarding-tactical-panel';
import { createDuelBoardingEncounter, type DuelBoardingLoadouts } from './duel-boarding';
import { boardingSoldierCards, type SoldierDrafts } from './duel-boarding-config';
import { combatBoardingCrew } from '../../systems/combat/combat-boarding-crew';
import { boardingMaps, boardingWreckDecks } from '../../data/boarding/boarding-maps';
import {
  createDuelArena,
  DUEL_MAPS,
  type DuelMapKind,
} from '../../systems/combat/duel-arena-presets';

function createLabel(text: string, control: HTMLElement): HTMLLabelElement {
  const label = document.createElement('label');
  label.textContent = text;
  label.append(control);
  return label;
}

function shipSelector(
  draft: DuelDraft,
  ships: readonly ShipDefinition[],
  rerender: () => void
): HTMLLabelElement {
  const select = document.createElement('select');
  for (const ship of ships) {
    const option = document.createElement('option');
    option.value = ship.id;
    option.textContent = ship.name;
    select.append(option);
  }
  select.value = draft.shipId;
  select.addEventListener('change', () => {
    draft.shipId = select.value;
    draft.weapons = [];
    draft.miningId = '';
    draft.salvageId = '';
    rerender();
  });
  return createLabel('Schiff', select);
}

function mineSelectors(
  draft: DuelDraft,
  ship: ShipDefinition,
  rerender: () => void
): HTMLLabelElement[] {
  return Array.from({ length: shipMineSlots(ship) }, (_, index) => {
    const select = document.createElement('select');
    const empty = document.createElement('option');
    empty.value = '';
    empty.textContent = 'Keine Mine';
    select.append(empty);
    for (const mine of SHIP_MINE_CATALOG.filter(
      (item) => item.tier <= shipModuleTierLimit(ship, 'mine')
    )) {
      const option = document.createElement('option');
      option.value = mine.id;
      option.textContent = mine.name;
      select.append(option);
    }
    select.value = draft.mines[index] ?? '';
    select.addEventListener('change', () => {
      draft.mines[index] = select.value;
      rerender();
    });
    return createLabel('Minenplatz ' + (index + 1) + ' (' + MINES_PER_SLOT + ' Minen)', select);
  });
}

const COMPONENT_SELECTORS = [
  ['reactor', 'reactorId', 'Plasma-Reaktor / Energiekern'],
  ['engine', 'engineId', 'Plasma-Triebwerk'],
  ['shield', 'shieldId', 'Schildgenerator'],
  ['hull', 'hullId', 'Hüllenstruktur'],
  ['armor', 'armorId', 'Richtungs-Hüllenpanzerung'],
  ['sensor', 'sensorId', 'Sensoren'],
  ['tractor', 'tractorId', 'Traktorstrahl'],
  ['mining', 'miningId', 'Mining-Laser'],
  ['salvage', 'salvageId', 'Bergungssystem'],
  ['cargo', 'cargoId', 'Frachtmodul'],
] as const satisfies readonly (readonly [ShipComponentType, keyof DuelDraft, string])[];

function equipmentSelector(
  draft: DuelDraft,
  ship: ShipDefinition,
  type: ShipComponentType,
  key: keyof DuelDraft,
  label: string,
  rerender: () => void
): HTMLLabelElement {
  const select = document.createElement('select');
  const optional = !['reactor', 'engine'].includes(type);
  if (optional) select.append(new Option('Nicht installiert', ''));
  for (const component of SHIP_COMPONENT_CATALOG[type] ?? []) {
    if (component.tier > shipModuleTierLimit(ship, type)) continue;
    const amount = type === 'reactor' ? (component.output ?? 0) : component.power;
    const labelText = type === 'reactor' ? 'Erzeugung' : 'Verbrauch';
    const optionText = component.name + ' · ' + labelText + ' ' + amount + ' MW';
    select.append(new Option(optionText, component.id));
  }
  const stored = draft[key];
  const defaults: Partial<Record<ShipComponentType, string>> = {
    reactor: 'reactor1',
    engine: 'engine1',
    shield: 'shield1',
    sensor: 'sensor1',
    tractor: 'tractor1',
  };
  select.value = typeof stored === 'string' ? stored : (defaults[type] ?? '');
  select.addEventListener('change', () => {
    // The selector keys are all optional scalar component identifiers.
    Object.assign(draft, { [key]: select.value });
    rerender();
  });
  return createLabel(label, select);
}

function upgradeSelector(
  draft: DuelDraft,
  ship: ShipDefinition,
  rerender: () => void
): HTMLElement {
  const select = document.createElement('select');
  for (const stage of [1, 2, 3])
    select.append(new Option('Stufe ' + stage + ' · MK I–' + stage * 3, String(stage)));
  select.value = String(draft.upgradeStage ?? 1);
  select.addEventListener('change', () => {
    const stage = Number(select.value);
    if (!isShipUpgradeStage(stage)) return;
    draft.upgradeStage = stage;
    const updated = duelShip(draft, ship);
    for (const [type, key] of COMPONENT_SELECTORS) {
      const current = draft[key];
      if (
        typeof current === 'string' &&
        (getShipComponent(type, current)?.tier ?? 0) > shipModuleTierLimit(updated, type)
      )
        Object.assign(draft, {
          [key]: type === 'reactor' ? 'reactor1' : type === 'engine' ? 'engine1' : '',
        });
    }
    draft.weapons = draft.weapons.map((id) =>
      (getShipComponent('weapon', id)?.tier ?? 0) <= shipModuleTierLimit(updated, 'weapon')
        ? id
        : ''
    );
    draft.mines = draft.mines
      .slice(0, shipMineSlots(updated))
      .map((id) =>
        (getShipComponent('mine', id)?.tier ?? 0) <= shipModuleTierLimit(updated, 'mine') ? id : ''
      );
    rerender();
  });
  return createLabel('Schiffsausbaustufe', select);
}

function powerBudget(draft: DuelDraft): HTMLElement {
  const energy = calculateShipModeEnergy(duelInstalledComponents(draft));
  const panel = document.createElement('p');
  panel.className = 'harrow-duel__energy';
  const combatExcess = Math.max(0, energy.combat - energy.output);
  const industryExcess = Math.max(0, energy.industrial - energy.output);
  const draw = (label: string, value: number): string => label + ' ' + value + ' MW';
  const summary = [
    draw('REAKTOR', energy.output),
    draw('KAMPF', energy.combat),
    draw('MINING', energy.mining),
    draw('BERGUNG', energy.salvage),
    draw('REISE', energy.travel),
    draw('INDUSTRIE IM KAMPF AUS', energy.shedInCombat),
  ];
  if (combatExcess) summary.push(draw('KAMPF-ÜBERLAST', combatExcess) + ' · Ausfallrisiko');
  if (industryExcess) summary.push(draw('ARBEITS-ÜBERLAST', industryExcess));
  panel.textContent = 'ENERGIE · ' + summary.join(' · ');
  return panel;
}

function crewSelector(draft: DuelDraft, rerender = () => {}): HTMLLabelElement {
  const select = document.createElement('select');
  for (const member of crewDefinitions) {
    const option = document.createElement('option');
    option.value = member.id;
    option.textContent =
      member.name +
      ' · ' +
      member.title +
      ' (Pilot ' +
      member.skills.piloting +
      ', Waffen ' +
      member.skills.weapons +
      ')';
    select.append(option);
  }
  select.value = draft.crewId;
  select.addEventListener('change', () => {
    draft.crewId = select.value;
    rerender();
  });
  return createLabel('Crew / Kommandant', select);
}

export function playerCard(
  index: number,
  draft: DuelDraft,
  ships: readonly ShipDefinition[],
  rerender: () => void
): HTMLElement {
  const card = document.createElement('section');
  card.className = 'harrow-duel__card';
  const heading = document.createElement('h2');
  heading.textContent = 'Spieler ' + (index + 1);
  const ship = duelShip(draft, ships.find((entry) => entry.id === draft.shipId) ?? ships[0]!);
  card.append(
    heading,
    shipSelector(draft, ships, rerender),
    upgradeSelector(draft, ship, rerender)
  );
  card.append(...buildDuelWeaponSections(draft, ship, rerender));
  for (const [type, key, label] of COMPONENT_SELECTORS) {
    if (shipModuleTierLimit(ship, type))
      card.append(equipmentSelector(draft, ship, type, key, label, rerender));
  }
  card.append(...mineSelectors(draft, ship, rerender));
  card.append(powerBudget(draft));
  card.append(crewSelector(draft, rerender));
  return card;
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

function logSlowDuelFrame(
  simulationStart: number,
  renderStart: number,
  encounter: string,
  elapsedSeconds: number
): void {
  const finished = performance.now();
  if (finished - simulationStart <= 80) return;
  console.warn('[Harrowdrift combat performance]', {
    simulationMs: Math.round(renderStart - simulationStart),
    renderMs: Math.round(finished - renderStart),
    encounter,
    elapsedSeconds: Math.round(elapsedSeconds),
  });
}

function duelSetups(
  drafts: [DuelDraft, DuelDraft],
  ships: ReturnType<typeof getPlayerShipDefinitions>,
  insignias: readonly [ShipInsignia, ShipInsignia] = DEFAULT_TEAMS
) {
  const marks = validateTeamInsignias(insignias);
  return drafts.map((draft, index) => ({
    ...duelCombatant(index, draft, getShipDefinition(draft.shipId) ?? ships[0]!),
    insignia: marks[index]!,
  }));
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

function createDuelLobbyShell(onBack: () => void) {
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

function boardingPlayerCard(
  index: number,
  draft: DuelDraft,
  ships: readonly ShipDefinition[],
  loadouts: SoldierDrafts,
  rerender: () => void
) {
  const card = document.createElement('section');
  card.className = 'harrow-duel__card';
  const ship = ships.find((entry) => entry.id === draft.shipId) ?? ships[0]!;
  const units = combatBoardingCrew(duelCombatant(index, draft, ship));
  const title = document.createElement('h2');
  title.textContent = 'Spieler ' + (index + 1) + ' · ' + units.length + ' Soldaten';
  card.append(
    title,
    shipSelector(draft, ships, rerender),
    crewSelector(draft, rerender),
    ...boardingSoldierCards(units, loadouts, index)
  );
  return card;
}

function openDuelBoarding(
  root: HTMLElement,
  setups: ReturnType<typeof duelSetups>,
  onFinish: () => void,
  mapId: string,
  playerAttacks: boolean,
  loadouts: DuelBoardingLoadouts
): ReturnType<typeof createBoardingTacticalPanel> {
  const seed = Math.floor(Math.random() * 0x7fffffff);
  const maps = [...boardingMaps, ...boardingWreckDecks];
  const encounter = createDuelBoardingEncounter(setups[0]!, setups[1]!, seed, {
    mapId: mapId || maps[seed % maps.length]!.id,
    playerAttacks,
    loadouts,
  });
  return createBoardingTacticalPanel({
    root,
    encounter,
    checkpointEnabled: false,
    missionTitle: setups[0]!.name + ' gegen ' + setups[1]!.name,
    missionBriefing: playerAttacks
      ? 'Spieler 1 entert. Rückzug über das eigene Doppelschott.'
      : 'Spieler 1 verteidigt. Nur der gegnerische Entertrupp kann evakuieren.',
    onFinish,
  });
}

function createLobbySpaceCombat(setups: ReturnType<typeof duelSetups>, mapKind: DuelMapKind) {
  // Preserve the same prepared combatants and shield defaults on every PvP map.
  const seed = Math.floor(Math.random() * 0x7fffffff);
  const arena = createDuelArena(mapKind, seed);
  return createStrategicCombatService(setups[0]!, setups[1]!, seed, arena);
}

function createDuelLobbyConfiguration(onBack: () => void) {
  const ships = getPlayerShipDefinitions();
  const crewIds = [crewDefinitions[0]!.id, crewDefinitions[1]!.id] as const;
  const drafts = createDefaultDuelDrafts(crewIds);
  const boardingDrafts = createDefaultDuelDrafts(crewIds);
  const {
    shell,
    cards,
    boardingCards,
    fight,
    boarding,
    mapSelect,
    boardingMapSelect,
    boardingRoleSelect,
  } = createDuelLobbyShell(onBack);
  const loadouts: [SoldierDrafts, SoldierDrafts] = [{}, {}];
  const insignias = createTeamInsigniaPickers(['Spieler 1 · Symbol', 'Spieler 2 · Symbol']);
  cards.before(insignias.element);
  const render = (): void => {
    cards.replaceChildren(...drafts.map((draft, index) => playerCard(index, draft, ships, render)));
    boardingCards.replaceChildren(
      ...boardingDrafts.map((draft, index) =>
        boardingPlayerCard(index, draft, ships, loadouts[index]!, render)
      )
    );
  };
  render();
  return {
    shell,
    fight,
    boarding,
    mapSelect,
    boardingMapSelect,
    boardingRoleSelect,
    loadouts,
    spaceSetups: () => duelSetups(drafts, ships, insignias.values()),
    boardingSetups: () => duelSetups(boardingDrafts, ships),
  };
}

export function createDuelLobby(
  root: HTMLElement,
  onBack: () => void,
  onCombatActiveChange: (active: boolean) => void = () => {}
): { destroy(): void } {
  const config = createDuelLobbyConfiguration(onBack);
  const { shell, fight, boarding, mapSelect, boardingMapSelect, boardingRoleSelect, loadouts } =
    config;
  root.replaceChildren(shell);
  let simulationPaused = false;
  const onPauseChange = (event: Event): void => {
    simulationPaused = (event as CustomEvent<{ paused: boolean }>).detail.paused;
  };
  window.addEventListener('sojourn:simulation-pause-change', onPauseChange);
  const audio = createGameAudioService();
  const settingsMenu = createSettingsMenu(audio, onBack);

  let activePanel: ReturnType<typeof createFleetNativeCombatPanel> | null = null;
  let boardingPanel: ReturnType<typeof createBoardingTacticalPanel> | null = null;
  let canceled = false;
  let frame = 0;
  let duelGeneration = 0;
  const stopSpaceDuel = (): void => {
    duelGeneration += 1;
    cancelAnimationFrame(frame);
    activePanel?.destroy();
    activePanel = null;
    audio.clearPlayerRcs();
  };
  const returnToLobby = (): void => {
    stopSpaceDuel();
    boardingPanel?.destroy();
    boardingPanel = null;
    root.replaceChildren(shell);
    onCombatActiveChange(false);
  };
  boarding.addEventListener('click', () => {
    stopSpaceDuel();
    boardingPanel?.destroy();
    onCombatActiveChange(true);
    boardingPanel = openDuelBoarding(
      root,
      config.boardingSetups(),
      returnToLobby,
      boardingMapSelect.value,
      boardingRoleSelect.value === 'attacker',
      loadouts
    );
  });
  fight.addEventListener('click', () => {
    stopSpaceDuel();
    const generation = duelGeneration;
    const setups = config.spaceSetups();
    const hardpoints = getShipDefinition(setups[0]!.shipId)?.sprite.hardpoints;
    const combat = createLobbySpaceCombat(setups, mapSelect.value as DuelMapKind);
    onCombatActiveChange(true);
    activePanel = createFleetNativeCombatPanel({
      root,
      combat,
      onReturn: returnToLobby,
    });
    let previous = performance.now();
    const tick = (now: number): void => {
      if (canceled || !activePanel || generation !== duelGeneration) return;
      const dt = Math.min((now - previous) / 1000, 0.08);
      previous = now;
      const simulationStart = performance.now();
      if (!simulationPaused) combat.advance(dt);
      const snapshot = combat.getSnapshot();
      updateCombatShipAudio(audio, hardpoints, simulationPaused ? null : snapshot, now / 1000);
      const renderStart = performance.now();
      activePanel.update();
      recordPerformance('pvp.duel.simulation', renderStart - simulationStart);
      recordPerformance('pvp.duel.render', performance.now() - renderStart);
      logSlowDuelFrame(simulationStart, renderStart, 'custom', snapshot.elapsedSeconds);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
  });
  return {
    destroy() {
      canceled = true;
      window.removeEventListener('sojourn:simulation-pause-change', onPauseChange);
      stopSpaceDuel();
      boardingPanel?.destroy();
      onCombatActiveChange(false);
      settingsMenu.destroy();
      audio.destroy();
      shell.remove();
    },
  };
}
