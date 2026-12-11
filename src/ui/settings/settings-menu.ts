import {
  detailLightingPreferences,
  setDetailLightingPreferences,
} from '../space/detail-space-lighting';
import type { GameAudioService } from '../../systems/audio/game-audio-service';
import { playerPortraitUrl, type PlayerProfile } from '../../core/player-profile';

export interface SettingsMenu {
  destroy(): void;
}

function percent(value: number): string {
  return Math.round(value * 100) + '%';
}

function appendConfirmationStyles(shell: HTMLDivElement): void {
  const style = document.createElement('style');
  style.textContent = `
    .settings-menu__panel { position: relative; }
    .settings-menu__confirm:not([hidden]) {
      position: absolute; inset: 0; z-index: 10; padding: 28px;
      display: flex; flex-direction: column; justify-content: center;
      background: #07151c; border: 1px solid #467c8c; color: #d0e3e8;
      box-sizing: border-box;
    }
    .settings-menu__confirm strong { color: #d0e3e8; letter-spacing: .07em; }
    .settings-menu__confirm p { line-height: 1.6; color: #f4d9a8; }
    .settings-menu__confirm-actions { display: flex; gap: 12px; flex-wrap: wrap; margin-top: 16px; }
    .settings-menu__confirm-actions button {
      flex: 1; min-width: 110px; padding: 12px;
      border: 1px solid #477b8b; background: #172e3b; color: #e0f3f6; cursor: pointer;
    }
    .settings-menu__confirm-actions [data-confirm-accept] {
      background: #28576a; border-color: #6bb6c2;
    }
    @media (max-width: 480px) {
      .settings-menu__confirm:not([hidden]) { padding: 16px; }
    }
  `;
  shell.append(style);
}

function detailLightingSection(): string {
  return `
        <section class="settings-menu__section">
          <div class="settings-menu__section-title">
            <strong>BELEUCHTUNG</strong>
            <span>Detailkarten und Kampf</span>
          </div>
          <label>
            <input data-detail-light-enabled type="checkbox" role="switch" />
            DYNAMISCHE BELEUCHTUNG
          </label>
          <small data-detail-light-mode></small>
          <label class="settings-menu__slider">
            <span>UMGEBUNGSLICHT</span>
            <output data-detail-light-value></output>
            <input data-detail-light-ambient type="range" min="8" max="100" step="1" />
          </label>
          <label>
            <input data-detail-headlights type="checkbox" />
            SCHEINWERFER
          </label>
        </section>
  `;
}

function createSettingsShell(): HTMLDivElement {
  const shell = document.createElement('div');
  shell.className = 'settings-menu';
  shell.innerHTML = `
    <header class="settings-menu__chrome" aria-label="Systemleiste">
      <div class="settings-menu__brand"><strong>SOJOURN</strong><span>SYSTEMKONSOLE</span></div>
      <button class="settings-menu__pause" type="button" aria-pressed="false"
        aria-label="Spiel pausieren" title="Simulation pausieren">PAUSE</button>
      <button
        class="settings-menu__toggle"
        type="button"
        aria-label="Menü und Einstellungen öffnen"
        aria-expanded="false"
        aria-controls="settings-menu-dialog"
        aria-keyshortcuts="Escape"
        title="Menü öffnen (Esc)"
      >MENÜ <span aria-hidden="true">· ESC</span></button>
    </header>

    <div class="settings-menu__backdrop" hidden></div>
    <section
      id="settings-menu-dialog"
      class="settings-menu__panel"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-menu-title"
      hidden
    >
      <header class="settings-menu__header">
        <div>
          <span>SOJOURN</span>
          <strong id="settings-menu-title">EINSTELLUNGEN</strong>
        </div>
        <button class="settings-menu__close" type="button" aria-label="Schließen">×</button>
      </header>

      <nav class="settings-menu__tabs" aria-label="Einstellungsbereiche">
        <button class="is-active" type="button" data-settings-tab="audio">AUDIO</button>
        <button type="button" data-settings-tab="game" disabled>SPIEL</button>
      </nav>

      <div class="settings-menu__confirm" role="alertdialog" aria-modal="true" aria-labelledby="settings-confirm-title" aria-describedby="settings-confirm-message" hidden>
        <strong id="settings-confirm-title"></strong>
        <p id="settings-confirm-message"></p>
        <div class="settings-menu__confirm-actions">
          <button type="button" data-confirm-cancel>ABBRECHEN</button>
          <button type="button" data-confirm-accept>BESTÄTIGEN</button>
        </div>
      </div>
      <div class="settings-menu__content">
        <section class="settings-menu__section" data-settings-view="audio">
          <div class="settings-menu__section-title">
            <strong>AUDIO</strong>
            <span>Wiedergabelautstärke</span>
          </div>

          <label class="settings-menu__slider">
            <span>UMGEBUNG</span>
            <output data-audio-value="ambience"></output>
            <input data-audio-volume="ambience" type="range" min="0" max="100" step="1" />
          </label>

          <label class="settings-menu__slider">
            <span>HAUPTTRIEBWERK</span>
            <output data-audio-value="engine"></output>
            <input data-audio-volume="engine" type="range" min="0" max="100" step="1" />
          </label>

          <label class="settings-menu__slider">
            <span>RCS</span>
            <output data-audio-value="rcs"></output>
            <input data-audio-volume="rcs" type="range" min="0" max="100" step="1" />
          </label>
        </section>

        ${detailLightingSection()}

        <section class="settings-menu__future">
          <span>KARRIERE</span>
          <button class="settings-menu__main-menu" type="button" data-career-save>
            SPIELSTAND SPEICHERN
          </button>
          <button class="settings-menu__main-menu" type="button" data-career-load>
            SPIELSTAND LADEN
          </button>
          <small role="status" data-career-status>
            Speichern im ruhenden Orbit oder Hafen
          </small>
        </section>
        <button class="settings-menu__main-menu" type="button">ZUM HAUPTMENÜ</button>
        <small class="settings-menu__main-menu-note">Der aktuelle Durchlauf wird beendet.</small>
      </div>
    </section>
  `;

  appendConfirmationStyles(shell);
  document.body.append(shell);
  document.body.classList.add('app-has-system-bar');

  return shell;
}

function createSettingsKeyHandler(
  panel: HTMLElement,
  setOpen: (open: boolean) => void
): (event: KeyboardEvent) => void {
  return (event: KeyboardEvent): void => {
    if (event.key === 'Escape') {
      if (event.repeat) return;
      if (
        panel.hidden &&
        document.querySelector(
          '.star-map-menu__drawer:not([hidden]), .combat-surrender-confirm:not([hidden])'
        )
      ) {
        return;
      }
      event.preventDefault();
      event.stopImmediatePropagation();
      setOpen(panel.hidden);
      return;
    }
    if (event.key !== 'Tab' || panel.hidden) return;
    const focusable = [
      ...panel.querySelectorAll<HTMLElement>(
        'button:not(:disabled), input:not(:disabled), a[href], [tabindex]:not([tabindex="-1"])'
      ),
    ];
    if (focusable.length === 0) return;
    const first = focusable[0]!;
    const last = focusable[focusable.length - 1]!;
    const focusOutside = !panel.contains(document.activeElement);
    if (event.shiftKey && (document.activeElement === first || focusOutside)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && (document.activeElement === last || focusOutside)) {
      event.preventDefault();
      first.focus();
    }
  };
}

function appendProfileIdentity(shell: HTMLDivElement, profile: PlayerProfile): void {
  const identity = document.createElement('div');
  identity.className = 'settings-menu__identity';
  const icon = document.createElement('div');
  icon.className = 'settings-menu__identity-icon';
  const portrait = playerPortraitUrl(profile.portraitId);
  if (portrait) {
    const image = document.createElement('img');
    image.src = portrait;
    image.alt = 'Kapitänsporträt';
    icon.append(image);
  } else {
    icon.textContent = String(profile.portraitId).padStart(2, '0');
  }
  const labels = document.createElement('div');
  labels.className = 'settings-menu__identity-labels';
  const captainName = document.createElement('strong');
  captainName.textContent = profile.captainName;
  const shipName = document.createElement('span');
  shipName.textContent = profile.shipName;
  labels.append(captainName, shipName);
  identity.append(icon, labels);
  shell.querySelector('.settings-menu__pause')?.before(identity);
}

function saveCareer(onSaveCareer: (() => void) | undefined, status: HTMLElement): void {
  try {
    onSaveCareer?.();
    status.textContent = 'Spielstand erfolgreich gespeichert.';
  } catch (error) {
    status.textContent =
      error instanceof Error ? error.message : 'Spielstand konnte nicht gespeichert werden.';
  }
}

function loadSavedCareer(onLoadCareer: (() => void) | undefined, status: HTMLElement): void {
  if (!onLoadCareer) return;
  try {
    onLoadCareer();
  } catch (error) {
    status.textContent =
      error instanceof Error ? error.message : 'Spielstand konnte nicht geladen werden.';
  }
}

function createSettingsConfirmation(shell: HTMLDivElement) {
  const confirm = shell.querySelector<HTMLElement>('.settings-menu__confirm')!;
  const confirmTitle = shell.querySelector<HTMLElement>('#settings-confirm-title')!;
  const confirmMessage = shell.querySelector<HTMLElement>('#settings-confirm-message')!;
  const confirmAccept = shell.querySelector<HTMLButtonElement>('[data-confirm-accept]')!;
  const confirmCancel = shell.querySelector<HTMLButtonElement>('[data-confirm-cancel]')!;
  let pendingAction: (() => void) | null = null;
  let previousConfirmFocus: HTMLElement | null = null;
  const hideConfirm = (restoreFocus = true): void => {
    confirm.hidden = true;
    pendingAction = null;
    if (restoreFocus) previousConfirmFocus?.focus();
    previousConfirmFocus = null;
  };
  const requestConfirm = (
    title: string,
    message: string,
    actionLabel: string,
    action: () => void
  ): void => {
    if (!confirm.hidden) return;
    previousConfirmFocus =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    pendingAction = action;
    confirmTitle.textContent = title;
    confirmMessage.textContent = message;
    confirmAccept.textContent = actionLabel;
    confirm.hidden = false;
    confirmCancel.focus();
  };
  const onConfirmCancel = (): void => hideConfirm();
  const onConfirmAccept = (): void => {
    const action = pendingAction;
    hideConfirm(false);
    action?.();
  };
  confirmCancel.addEventListener('click', onConfirmCancel);
  confirmAccept.addEventListener('click', onConfirmAccept);

  const handleKeyDown = (event: KeyboardEvent): boolean => {
    if (confirm.hidden) return false;
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopImmediatePropagation();
      hideConfirm();
    } else if (event.key === 'Tab') {
      const first = confirmCancel;
      const last = confirmAccept;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
    return true;
  };
  return {
    request: requestConfirm,
    hide: hideConfirm,
    isOpen: () => !confirm.hidden,
    handleKeyDown,
    destroy: () => {
      confirmCancel.removeEventListener('click', onConfirmCancel);
      confirmAccept.removeEventListener('click', onConfirmAccept);
    },
  };
}

export const AUDIO_VOLUME_CONTROLS = [
  { id: 'ambience', label: 'Umgebung', setting: 'ambienceVolume', setter: 'setAmbienceVolume' },
  { id: 'engine', label: 'Haupttriebwerk', setting: 'engineVolume', setter: 'setEngineVolume' },
  { id: 'rcs', label: 'RCS', setting: 'rcsVolume', setter: 'setRcsVolume' },
] as const;

export function bindAudioVolumeControl(
  audio: GameAudioService,
  control: (typeof AUDIO_VOLUME_CONTROLS)[number],
  input: HTMLInputElement,
  output: HTMLOutputElement
): () => void {
  const refresh = (): void => {
    const value = audio.getSettings()[control.setting];
    input.value = String(Math.round(value * 100));
    output.value = percent(value);
  };
  const onInput = (): void => {
    audio[control.setter](Number(input.value) / 100);
    refresh();
  };
  refresh();
  input.addEventListener('input', onInput);
  return () => input.removeEventListener('input', onInput);
}

function bindSettingsAudio(audio: GameAudioService, shell: HTMLDivElement): () => void {
  const detach = AUDIO_VOLUME_CONTROLS.map((control) =>
    bindAudioVolumeControl(
      audio,
      control,
      shell.querySelector<HTMLInputElement>(`[data-audio-volume="${control.id}"]`)!,
      shell.querySelector<HTMLOutputElement>(`[data-audio-value="${control.id}"]`)!
    )
  );
  return () => detach.forEach((unbind) => unbind());
}

function bindPauseButton(
  button: HTMLButtonElement,
  onPauseChange?: (paused: boolean) => void
): () => void {
  let paused = false;
  const setPaused = (next: boolean): void => {
    paused = next;
    button.textContent = paused ? 'FORTSETZEN' : 'PAUSE';
    button.setAttribute('aria-pressed', String(paused));
    button.setAttribute('aria-label', paused ? 'Spiel fortsetzen' : 'Spiel pausieren');
    button.title = paused ? 'Simulation fortsetzen' : 'Simulation pausieren';
    button.classList.toggle('is-paused', paused);
    window.dispatchEvent(
      new CustomEvent('sojourn:simulation-pause-change', { detail: { paused } })
    );
    onPauseChange?.(paused);
  };
  const onPause = (): void => setPaused(!paused);
  const onKeyDown = (event: KeyboardEvent): void => {
    const target = event.target;
    const typingOrActivatingControl =
      target instanceof Element &&
      Boolean(target.closest('input, select, textarea, button, a[href], [contenteditable="true"]'));
    if (
      event.code !== 'Space' ||
      event.repeat ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.defaultPrevented ||
      typingOrActivatingControl
    )
      return;
    event.preventDefault();
    event.stopImmediatePropagation();
    onPause();
  };
  button.addEventListener('click', onPause);
  window.addEventListener('keydown', onKeyDown, true);
  return () => {
    button.removeEventListener('click', onPause);
    window.removeEventListener('keydown', onKeyDown, true);
  };
}

function bindDetailLightingSettings(shell: HTMLDivElement): void {
  const enabled = shell.querySelector<HTMLInputElement>('[data-detail-light-enabled]')!;
  const mode = shell.querySelector<HTMLElement>('[data-detail-light-mode]')!;
  const ambient = shell.querySelector<HTMLInputElement>('[data-detail-light-ambient]')!;
  const headlights = shell.querySelector<HTMLInputElement>('[data-detail-headlights]')!;
  const lightValue = shell.querySelector<HTMLOutputElement>('[data-detail-light-value]')!;
  const lighting = detailLightingPreferences();
  enabled.checked = lighting.enabled;
  ambient.value = String(Math.round(lighting.ambient * 100));
  headlights.checked = lighting.headlights;
  const syncControls = (): void => {
    ambient.disabled = !enabled.checked;
    headlights.disabled = !enabled.checked;
    lightValue.value = `${ambient.value}%`;
    mode.textContent = enabled.checked ? 'Dynamische Darstellung' : 'Klassische Darstellung';
  };
  const updateLighting = (): void => {
    setDetailLightingPreferences(Number(ambient.value) / 100, headlights.checked, enabled.checked);
    syncControls();
  };
  syncControls();
  enabled.addEventListener('change', updateLighting);
  ambient.addEventListener('input', updateLighting);
  headlights.addEventListener('change', updateLighting);
}

export function createSettingsMenu(
  audio: GameAudioService,
  onReturnToMainMenu: () => void,
  profile?: PlayerProfile,
  onSaveCareer?: () => void,
  onLoadCareer?: () => void,
  onPauseChange?: (paused: boolean) => void
): SettingsMenu {
  document.querySelector('.settings-menu')?.remove();

  const shell = createSettingsShell();
  bindDetailLightingSettings(shell);
  if (profile) appendProfileIdentity(shell, profile);

  const toggle = shell.querySelector<HTMLButtonElement>('.settings-menu__toggle')!;
  const pause = shell.querySelector<HTMLButtonElement>('.settings-menu__pause')!;
  const panel = shell.querySelector<HTMLElement>('.settings-menu__panel')!;
  const backdrop = shell.querySelector<HTMLElement>('.settings-menu__backdrop')!;
  const close = shell.querySelector<HTMLButtonElement>('.settings-menu__close')!;
  const mainMenu = shell.querySelector<HTMLButtonElement>(
    '.settings-menu__main-menu:not([data-career-save]):not([data-career-load])'
  )!;
  const save = shell.querySelector<HTMLButtonElement>('[data-career-save]')!;
  const load = shell.querySelector<HTMLButtonElement>('[data-career-load]')!;
  const saveStatus = shell.querySelector<HTMLElement>('[data-career-status]')!;
  const confirmation = createSettingsConfirmation(shell);
  save.disabled = !onSaveCareer;
  load.disabled = !onLoadCareer;
  let detachAudio: (() => void) | null = null;
  const detachPause = bindPauseButton(pause, onPauseChange);
  let previouslyFocused: HTMLElement | null = null;
  const setOpen = (open: boolean): void => {
    const wasOpen = !panel.hidden;
    if (open && !wasOpen) {
      previouslyFocused =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
    }
    panel.hidden = !open;
    backdrop.hidden = !open;
    toggle.hidden = open;
    toggle.setAttribute('aria-expanded', String(open));
    shell.classList.toggle('is-open', open);
    if (!open && confirmation.isOpen()) confirmation.hide(false);
    if (open) {
      detachAudio?.();
      detachAudio = bindSettingsAudio(audio, shell);
      close.focus();
    } else if (wasOpen) {
      const focusTarget = previouslyFocused?.isConnected ? previouslyFocused : toggle;
      previouslyFocused = null;
      focusTarget.focus();
    }
  };

  const onToggle = (): void => setOpen(panel.hidden);
  const onClose = (): void => setOpen(false);
  const onMainMenu = (): void =>
    confirmation.request(
      'ZUM HAUPTMENÜ?',
      'Der aktuelle Durchlauf wird beendet. Ungespeicherter Fortschritt geht verloren.',
      'ZUM HAUPTMENÜ',
      onReturnToMainMenu
    );
  const onSave = (): void => saveCareer(onSaveCareer, saveStatus);
  const onLoad = (): void => {
    if (!onLoadCareer) return;
    confirmation.request(
      'SPIELSTAND LADEN?',
      'Ungespeicherter Fortschritt geht verloren.',
      'SPIELSTAND LADEN',
      () => loadSavedCareer(onLoadCareer, saveStatus)
    );
  };
  const baseKeyHandler = createSettingsKeyHandler(panel, setOpen);
  const onKeyDown = (event: KeyboardEvent): void => {
    if (!confirmation.handleKeyDown(event)) baseKeyHandler(event);
  };
  toggle.addEventListener('click', onToggle);
  backdrop.addEventListener('click', onClose);
  close.addEventListener('click', onClose);
  mainMenu.addEventListener('click', onMainMenu);
  save.addEventListener('click', onSave);
  load.addEventListener('click', onLoad);
  window.addEventListener('keydown', onKeyDown, true);

  setOpen(false);

  return {
    destroy() {
      detachAudio?.();
      detachPause();
      toggle.removeEventListener('click', onToggle);
      backdrop.removeEventListener('click', onClose);
      close.removeEventListener('click', onClose);
      mainMenu.removeEventListener('click', onMainMenu);
      save.removeEventListener('click', onSave);
      load.removeEventListener('click', onLoad);
      window.removeEventListener('keydown', onKeyDown, true);
      confirmation.destroy();
      shell.remove();
      document.body.classList.remove('app-has-system-bar');
    },
  };
}
