import { createStartMenu, type StartMenuAction } from '../ui/start/start-menu';
import { measurePerformance, recordPerformance } from '../core/performance-diagnostics';
import { createCampaignSelectionMenu } from '../ui/start/campaign-selection-menu';
import { campaignMenuPackages, TUTORIAL_SELECTION_ID } from '../data/campaigns/manifest';
import {
  createCampaignSelection,
  type CampaignSelection,
} from '../systems/campaigns/campaign-selection';
import { createCharacterEditor } from '../ui/start/character-editor';
import { createCampaignLoadingScreen } from '../ui/start/campaign-loading';
import { withPlayerShipName, type PlayerProfile } from '../core/player-profile';
import { launchFleetField } from './fleet-field-session';
import { createCombatTestTabs } from '../ui/start/combat-test-tabs';
import { createGameAudioService, createMenuMusic } from '../systems/audio/game-audio-service';
import { bindSettingsTabs, createOllamaSettings } from '../ui/settings/ollama-settings';
import { AUDIO_VOLUME_CONTROLS, bindAudioVolumeControl } from '../ui/settings/settings-menu';
import {
  mainScenario,
  scenarioForCampaignSelection,
  tutorialScenario,
  type CampaignScenario,
} from '../data/campaigns/campaign-scenarios';
import { createNavigationService } from '../systems/navigation';
import {
  DEFAULT_PLAYER_SHIP_ID,
  getShipDefinition,
  resolveShipGameplayStats,
  starterShipIdForOwnedShips,
} from '../systems/ships';
import { createGameController } from './game-controller';
import {
  prepareControllerCareer,
  type PreparedControllerCareer,
} from './game-controller-career-resume';
import { createCareerSaveStore } from '../systems/persistence/career-save-store';
import type { GameController } from './game-controller-types';

export function bootstrap(root: HTMLElement | null): void {
  if (!root) throw new Error('HARROWDRIFT app root is missing.');
  showMainMenu(root, createCampaignSelection(campaignMenuPackages), createMenuMusic());
}

function launchCampaign(
  root: HTMLElement,
  profile: PlayerProfile,
  selection: CampaignSelection,
  music: ReturnType<typeof createMenuMusic>,
  restored?: PreparedControllerCareer,
  scenario: CampaignScenario = restored?.scenario ?? mainScenario
): void {
  const ship = restored
    ? restored.session.commerce.ships.ownership.resolve(
        restored.session.commerce.ships.activeShipId
      )
    : getShipDefinition(DEFAULT_PLAYER_SHIP_ID);
  if (!ship) throw new Error('SOJOURN starting ship is missing.');

  music.setActive(false);
  const loading = createCampaignLoadingScreen();
  let running = true;
  let game: GameController | null = null;
  let previousTime = 0;

  const frame = (time: number): void => {
    if (!running || !game) return;
    const deltaSeconds = (time - previousTime) / 1000;
    previousTime = time;
    recordPerformance('frame.interval', deltaSeconds * 1000);
    const currentGame = game;
    measurePerformance('frame.controller', () => currentGame.tick(deltaSeconds));
    requestAnimationFrame(frame);
  };

  const start = (): void => {
    if (!running) return;
    try {
      const navigation =
        restored?.session.navigationWorld.navigation ??
        createNavigationService(
          scenario.world,
          scenario.world.startLocationId,
          ship.navigation.cruiseSpeed
        );
      game = createGameController({
        root,
        ship: restored
          ? withPlayerShipName(
              ship,
              profile,
              starterShipIdForOwnedShips(
                restored.session.commerce.ships.ownership.snapshot().ownedShipIds
              )
            )
          : withPlayerShipName(ship, profile),
        playerProfile: profile,
        navigation,
        scenario,
        campaignSelection: selection.snapshot(),
        ...(restored
          ? {
              restoredSession: restored.session,
              onCareerContextReady: restored.bindController,
            }
          : {}),
        onLoadCareer: () => {
          // Prepare and validate the replacement before touching the running session.
          const result = createCareerSaveStore(window.localStorage, scenario.world.id).read();
          if (!result.ok) throw new Error('Kein gültiger Karriere-Spielstand vorhanden.');
          const staged = prepareControllerCareer(result.snapshot);
          running = false;
          loading.destroy();
          game?.destroy();
          launchCampaign(root, staged.session.profile, selection, music, staged);
        },
        onReturnToMainMenu: () => {
          if (!running) return;
          running = false;
          loading.destroy();
          game?.destroy();
          showMainMenu(root, selection, music);
        },
      });
      loading.update(1);
      loading.destroy();
      previousTime = performance.now();
      requestAnimationFrame(frame);
    } catch (error) {
      running = false;
      loading.destroy();
      showMainMenu(root, selection, music);
      throw error;
    }
  };

  // Allow the loading screen to be painted before any world construction.
  requestAnimationFrame(() => requestAnimationFrame(start));
}

function canContinueCareer(scenario: CampaignScenario = mainScenario): boolean {
  try {
    return createCareerSaveStore(window.localStorage, scenario.world.id).read().ok;
  } catch {
    return false;
  }
}

function showMainMenu(
  root: HTMLElement,
  selection: CampaignSelection,
  music: ReturnType<typeof createMenuMusic>
): void {
  music.setActive(true);
  document.querySelector('.settings-menu')?.remove();
  document.body.classList.remove('app-has-system-bar');
  let current: { destroy(): void } | null = null;
  const navigate = (action: StartMenuAction): void => {
    current?.destroy();
    if (action === 'campaign' || action === 'tutorial') {
      if (action === 'tutorial') selection.setEnabled(TUTORIAL_SELECTION_ID, true);
      const scenario = scenarioForCampaignSelection(selection.snapshot());
      current = createCharacterEditor(
        root,
        (profile) => {
          current?.destroy();
          launchCampaign(root, profile, selection, music, undefined, scenario);
        },
        () => showMainMenu(root, selection, music),
        resolveShipGameplayStats(getShipDefinition(DEFAULT_PLAYER_SHIP_ID)!).stations
      );
    } else if (action === 'continue' || action === 'load' || action === 'tutorial-load') {
      try {
        const scenario = action === 'tutorial-load' ? tutorialScenario : mainScenario;
        const saved = createCareerSaveStore(window.localStorage, scenario.world.id).read();
        if (!saved.ok) throw new Error('Kein gültiger Karriere-Spielstand vorhanden.');
        const staged = prepareControllerCareer(saved.snapshot);
        launchCampaign(root, staged.session.profile, selection, music, staged);
      } catch (error) {
        showMainMenu(root, selection, music);
        window.alert(
          error instanceof Error
            ? error.message
            : 'Der Karriere-Spielstand kann nicht geladen werden.'
        );
      }
    } else if (action === 'campaigns') {
      current = createCampaignSelectionMenu(
        root,
        selection,
        () => showMainMenu(root, selection, music),
        () => navigate('campaign')
      );
    } else if (action === 'pvp') {
      current = createCombatTestTabs(
        root,
        () => {
          current?.destroy();
          showMainMenu(root, selection, music);
        },
        launchFleetField,
        (active) => music.setActive(!active)
      );
    } else if (action === 'options') {
      showStartOptions(root, () => showMainMenu(root, selection, music));
    } else {
      root.replaceChildren();
      const button = document.createElement('button');
      button.textContent = 'Zurück zum Hauptmenü';
      button.addEventListener('click', () => showMainMenu(root, selection, music));
      root.append(button);
    }
  };
  current = createStartMenu(
    root,
    navigate,
    canContinueCareer(),
    canContinueCareer(tutorialScenario)
  );
}

function showStartOptions(root: HTMLElement, back: () => void): void {
  const audio = createGameAudioService();
  const screen = document.createElement('section');
  screen.className = 'harrow-duel';
  const title = document.createElement('h1');
  title.textContent = 'HARROWDRIFT · OPTIONEN';
  const description = document.createElement('p');
  description.textContent = 'Audioeinstellungen gelten auch im Kampagnenspiel.';
  const tabs = document.createElement('nav');
  tabs.className = 'settings-menu__tabs';
  tabs.innerHTML =
    '<button type="button" data-settings-tab="audio">AUDIO</button><button type="button" data-settings-tab="ai">KI</button>';
  const audioSettings = document.createElement('section');
  audioSettings.dataset.settingsView = 'audio';
  audioSettings.append(description);
  screen.append(title, tabs, audioSettings, createOllamaSettings());
  bindSettingsTabs(screen);
  for (const control of AUDIO_VOLUME_CONTROLS) {
    const row = document.createElement('label');
    row.className = 'harrow-options__slider';
    row.textContent = control.label;
    const input = document.createElement('input');
    input.type = 'range';
    input.min = '0';
    input.max = '100';
    input.step = '1';
    const output = document.createElement('output');
    bindAudioVolumeControl(audio, control, input, output);
    row.append(input, output);
    audioSettings.append(row);
  }
  const button = document.createElement('button');
  button.textContent = 'Zurück zum Hauptmenü';
  button.addEventListener('click', () => {
    audio.destroy();
    back();
  });
  screen.append(button);
  root.replaceChildren(screen);
}
