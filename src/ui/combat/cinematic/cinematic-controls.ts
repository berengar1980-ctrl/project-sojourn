import type { CinematicMode, CinematicSettings } from './cinematic-director';

export interface CinematicControls {
  readonly element: HTMLElement;
  update(ships: readonly { id: string; name: string }[]): void;
}

export function createCinematicControls(
  doc: Document,
  change: (settings: CinematicSettings) => void
): CinematicControls {
  const element = doc.createElement('div');
  element.className = 'sojourn-cinematic-controls';
  element.style.cssText =
    'position:absolute;top:10px;left:50%;transform:translateX(-50%);z-index:41;' +
    'display:none;align-items:center;justify-content:center;flex-wrap:wrap;max-width:95vw;' +
    'gap:8px;color:#c7d4da;font:11px monospace;';
  const target = doc.createElement('select');
  target.setAttribute('aria-label', 'Kameraziel');
  const mode = doc.createElement('select');
  mode.setAttribute('aria-label', 'Regiestil');
  for (const [value, name] of [
    ['balanced', 'AUSGEWOGEN'],
    ['action', 'ACTION'],
    ['documentary', 'DOKUMENTARISCH'],
    ['epic', 'EPISCH'],
  ]) {
    const option = doc.createElement('option');
    option.value = value ?? '';
    option.textContent = name ?? '';
    mode.append(option);
  }
  mode.value = 'balanced';
  const shake = doc.createElement('input');
  shake.type = 'checkbox';
  shake.checked = true;
  const shakeLabel = doc.createElement('label');
  shakeLabel.append(shake, doc.createTextNode('KAMERAZITTERN'));
  const frequency = doc.createElement('select');
  frequency.setAttribute('aria-label', 'Häufigkeit Kamerawechsel');
  for (const [value, name] of [
    ['3', 'SCHNELL'],
    ['5.5', 'NORMAL'],
    ['10', 'LANGSAM'],
  ]) {
    const option = doc.createElement('option');
    option.value = value ?? '';
    option.textContent = name ?? '';
    frequency.append(option);
  }
  frequency.value = '5.5';
  const rotation = doc.createElement('input');
  rotation.type = 'checkbox';
  rotation.checked = true;
  const label = doc.createElement('label');
  label.append(rotation, doc.createTextNode('DREHUNG'));
  const playback = doc.createElement('select');
  playback.setAttribute('aria-label', 'Kameraführung');
  for (const [value, title] of [
    ['live', 'LIVE'],
    ['cinema', 'KINOREGIE'],
    ['replay', 'KINOREGIE + ZEITLUPE'],
  ] as const) {
    const option = doc.createElement('option');
    option.value = value;
    option.textContent = title;
    playback.append(option);
  }
  playback.value = 'cinema';
  const emit = (): void =>
    change({
      interval: Number(frequency.value),
      rotation: rotation.checked,
      shipId: target.value || null,
      live: playback.value === 'live',
      replay: playback.value === 'replay',
      mode: mode.value as CinematicMode,
      shake: shake.checked,
    });
  for (const control of [target, mode, frequency, rotation, shake, playback])
    control.addEventListener('change', emit);
  element.append(target, mode, frequency, label, shakeLabel, playback);
  let signature: string | null = null;
  return {
    element,
    update(ships) {
      const next = JSON.stringify(ships);
      if (next === signature) return;
      signature = next;
      const selected = target.value;
      target.replaceChildren();
      for (const ship of [{ id: '', name: 'AUTOMATISCHE REGIE' }, ...ships]) {
        const option = doc.createElement('option');
        option.value = ship.id;
        option.textContent = ship.name;
        target.append(option);
      }
      target.value = ships.some((ship) => ship.id === selected) ? selected : '';
      if (target.value !== selected) emit();
    },
  };
}

/** A small canvas-only roll; tactical projection and hit testing remain unmodified. */
export function applyCinematicRotation(
  context: CanvasRenderingContext2D,
  width: number,
  height: number,
  angle: number
): void {
  if (Math.abs(angle) < 0.0001 || width <= 0 || height <= 0) return;
  context.translate(width / 2, height / 2);
  const aspect = Math.max(width / height, height / width);
  const overscan = Math.abs(Math.cos(angle)) + aspect * Math.abs(Math.sin(angle));
  context.scale(overscan, overscan);
  context.rotate(angle);
  context.translate(-width / 2, -height / 2);
}
