import type { TopdownMapRenderer, StarMapDisplayMode } from './topdown-map-renderer';

let preferredDisplayMode: StarMapDisplayMode = 'nav';
let preferredLabelsVisible = true;

export function bindMapDisplayOptions(
  shell: HTMLElement,
  renderer: TopdownMapRenderer,
  modeToggle: HTMLButtonElement,
  labelToggle: HTMLButtonElement,
  resetButton: HTMLButtonElement
): void {
  resetButton.addEventListener('click', () => renderer.resetCamera());
  const focusButton = document.createElement('button');
  focusButton.type = 'button';
  focusButton.className = 'star-map-menu__action';
  focusButton.textContent = 'ZIEL / SCHIFF FOKUSSIEREN';
  focusButton.addEventListener('click', () => renderer.focusSelection());
  resetButton.after(focusButton);
  const applyDisplayMode = (mode: StarMapDisplayMode): void => {
    const actual = renderer.setDisplayMode(mode);
    preferredDisplayMode = actual;
    shell.classList.toggle('is-nav-mode', actual === 'nav');
    modeToggle.textContent = {
      nav: 'ANSICHT // NAV',
      physical: 'ANSICHT // PHYSISCH',
      'stellar-3d': 'ANSICHT // 3D',
    }[actual];
    modeToggle.title = mode === actual ? '' : 'WebGL nicht verfügbar – NAV als Rückfall';
    const mapControls = shell.querySelector('.map-controls');
    if (mapControls) {
      mapControls.textContent =
        actual === 'stellar-3d'
          ? 'RECHTS / SHIFT-ZIEHEN · DREHEN   MAUSRAD · ZOOM   DOPPELKLICK · RESET'
          : 'DOPPELKLICK · ANSICHT ZURÜCKSETZEN   MAUSRAD · ZOOM';
    }
  };
  modeToggle.addEventListener('click', () =>
    applyDisplayMode(
      preferredDisplayMode === 'nav'
        ? 'physical'
        : preferredDisplayMode === 'physical'
          ? 'stellar-3d'
          : 'nav'
    )
  );
  labelToggle.addEventListener('click', () => {
    preferredLabelsVisible = !preferredLabelsVisible;
    labelToggle.textContent = preferredLabelsVisible ? 'NAMEN // AN' : 'NAMEN // AUS';
    labelToggle.classList.toggle('is-off', !preferredLabelsVisible);
    renderer.setLabelsVisible(preferredLabelsVisible);
  });
  applyDisplayMode(preferredDisplayMode);
  labelToggle.textContent = preferredLabelsVisible ? 'NAMEN // AN' : 'NAMEN // AUS';
  labelToggle.classList.toggle('is-off', !preferredLabelsVisible);
  renderer.setLabelsVisible(preferredLabelsVisible);
}
