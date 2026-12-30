import { createCinematicControls } from './cinematic-controls';
import type { CinematicSettings } from './cinematic-director';

export interface CinematicOverlay {
  setActive(active: boolean): void;
  updateShips(ships: readonly { id: string; name: string }[]): void;
  dispose(): void;
}

const TOGGLE = 'sojourn-cinematic-toggle';
const ACTIVE = 'sojourn-cinematic-active';
const installedDocuments = new WeakSet<Document>();

export function cinematicHudHidden(canvas: HTMLCanvasElement): boolean {
  return canvas.parentElement?.classList.contains(ACTIVE) ?? false;
}

function installControls(doc: Document): void {
  if (installedDocuments.has(doc)) return;
  installedDocuments.add(doc);
  const style = doc.createElement('style');
  style.textContent = `
    .${ACTIVE} > :not(canvas):not(.${TOGGLE}):not(.sojourn-cinematic-controls):not(.sojourn-autopilot-toggle):not(.sojourn-combat-radio) { display: none !important; }
    .${ACTIVE} > .sojourn-cinematic-controls { display: flex !important; }
    .${TOGGLE} {
      position: absolute; bottom: 12px; left: 50%; transform: translateX(-50%); z-index: 40;
      cursor: pointer; border: 1px solid #607c89; background: #101c24;
      color: #dbeef3; font: 11px ui-monospace, monospace; padding: 7px 10px;
    }
  `;
  doc.head.append(style);
  // One delegated handler per document; detached scenes never retain a key listener.
  doc.addEventListener(
    'keydown',
    (event) => {
      if (event.repeat || event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return;
      if (
        event.target instanceof Element &&
        event.target.closest('input, textarea, select, [contenteditable]')
      )
        return;
      const key = event.key.toLowerCase();
      if (key !== 'c' && key !== 'escape') return;
      const buttons = [...doc.querySelectorAll<HTMLButtonElement>('.' + TOGGLE)];
      const button = buttons.reverse().find((candidate) => candidate.getClientRects().length > 0);
      if (!button || (key === 'escape' && button.getAttribute('aria-pressed') !== 'true')) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      button.click();
    },
    true
  );
}

/** Owns only the temporary viewport UI; never changes stored display preferences. */
export function createCinematicOverlay(
  canvas: HTMLCanvasElement,
  toggle: () => void,
  configure: (settings: CinematicSettings) => void
): CinematicOverlay | null {
  const parent = canvas.parentElement;
  if (!parent || !canvas.isConnected || typeof document === 'undefined') return null;
  const doc = canvas.ownerDocument;
  installControls(doc);
  const button = doc.createElement('button');
  button.type = 'button';
  button.className = TOGGLE;
  button.textContent = 'KINOMODUS · C';
  button.setAttribute('aria-pressed', 'false');
  button.setAttribute('aria-keyshortcuts', 'C Escape');
  button.addEventListener('click', () => {
    if (!active && parent.querySelector('[role="dialog"]:not([hidden])')) return;
    toggle();
  });
  const controls = createCinematicControls(doc, configure);
  parent.append(button, controls.element);

  let active = false;
  const blockedEvents = [
    'pointerdown',
    'pointermove',
    'pointerup',
    'pointercancel',
    'click',
    'dblclick',
    'contextmenu',
    'wheel',
  ];
  const blockInput = (event: Event): void => {
    if (!active) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  };
  for (const type of blockedEvents)
    canvas.addEventListener(type, blockInput, { capture: true, passive: false });

  const setActive = (next: boolean): void => {
    active = next;
    parent.classList.toggle(ACTIVE, active);
    button.textContent = active ? 'KINOMODUS VERLASSEN · C / ESC' : 'KINOMODUS · C';
    button.setAttribute('aria-pressed', String(active));
  };
  return {
    setActive,
    updateShips: controls.update,
    dispose() {
      setActive(false);
      for (const type of blockedEvents) canvas.removeEventListener(type, blockInput, true);
      button.remove();
      controls.element.remove();
    },
  };
}

export function paintCinematicBars(
  context: CanvasRenderingContext2D,
  width: number,
  height: number
): void {
  const barHeight = Math.round(height * 0.085);
  context.save();
  context.fillStyle = '#000';
  context.fillRect(0, 0, width, barHeight);
  context.fillRect(0, height - barHeight, width, barHeight);
  context.restore();
}
