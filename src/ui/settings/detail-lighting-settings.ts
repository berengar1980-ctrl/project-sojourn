import {
  detailLightingPreferences,
  setDetailLightingPreferences,
} from '../space/detail-space-lighting';

export function detailLightingSection(): string {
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

export function bindDetailLightingSettings(shell: HTMLDivElement): void {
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
