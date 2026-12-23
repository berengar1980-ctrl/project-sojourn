import type { PhysicalShipState } from '../../core/physical-ship-state';
import type { StrategicCombatService } from '../../systems/combat/strategic-combat-service-types';
import { setManualFlightInput } from '../../systems/navigation/manual-flight-control';

const FLIGHT_KEYS = new Set([
  'KeyW',
  'KeyS',
  'KeyA',
  'KeyD',
  'KeyQ',
  'KeyE',
  'KeyB',
  'ShiftLeft',
  'ShiftRight',
]);

function editable(target: EventTarget | null): boolean {
  return (
    target instanceof Element &&
    Boolean(target.closest('input, textarea, select, [contenteditable]'))
  );
}

function activeCinematic(doc: Document): HTMLButtonElement | undefined {
  return [
    ...doc.querySelectorAll<HTMLButtonElement>('.sojourn-cinematic-toggle[aria-pressed="true"]'),
  ].find((button) => button.getClientRects().length > 0);
}

function modalOpen(doc: Document): boolean {
  return [
    ...doc.querySelectorAll<HTMLElement>('dialog[open], [aria-modal="true"]:not([hidden])'),
  ].some((dialog) => dialog.getClientRects().length > 0);
}

export function combatFlightActor(combat: StrategicCombatService): PhysicalShipState | undefined {
  return combat.getPlayerFlightActor
    ? combat.getPlayerFlightActor()
    : combat.getParallelActor?.('attacker');
}

const focus = new WeakMap<Document, PhysicalShipState>();
export function manualCameraTarget(doc: Document) {
  return focus.get(doc)?.position;
}
export function manualFlightViewActive(doc: Document): boolean {
  return [
    ...doc.querySelectorAll<HTMLButtonElement>('.sojourn-autopilot-toggle[data-manual="true"]'),
  ].some((button) => button.getClientRects().length > 0);
}

/** The live input lease follows only the explicitly selected player actor. */
class AutopilotControl {
  readonly button: HTMLButtonElement;
  private readonly keys = new Set<string>();
  private readonly listeners = new AbortController();
  private ship: PhysicalShipState;
  private manual = false;

  constructor(root: HTMLElement, ship: PhysicalShipState) {
    this.ship = ship;
    const doc = root.ownerDocument;
    this.button = doc.createElement('button');
    this.button.type = 'button';
    this.button.className = 'sojourn-autopilot-toggle';
    this.button.style.cssText =
      'position:fixed;bottom:15px;right:15px;z-index:42;padding:8px 11px;' +
      'border:1px solid #607c89;background:#101c24;color:#dbeef3;cursor:pointer;font:12px monospace;';
    this.button.setAttribute('aria-keyshortcuts', 'P');
    this.button.addEventListener('click', () => this.toggle());
    root.append(this.button);
    this.render();
    this.bind(doc);
  }

  update(ship: PhysicalShipState): void {
    if (ship === this.ship) return;
    setManualFlightInput(this.ship, null);
    this.ship = ship;
    this.clearKeys();
  }

  private render(): void {
    this.button.dataset.manual = String(this.manual);
    this.button.setAttribute('aria-pressed', String(!this.manual));
    this.button.textContent = this.manual ? 'AUTOPILOT: AUS · P' : 'AUTOPILOT: AN · P';
    this.button.title = this.manual
      ? 'W/S Schub · A/D Drehung · Q/E RCS · B Bremsen · Shift Kampfboost'
      : 'Autopilot ausschalten (P)';
    this.button.style.borderColor = this.manual ? '#d29e58' : '#607c89';
  }

  private toggle(): void {
    if (modalOpen(this.button.ownerDocument)) return;
    activeCinematic(this.button.ownerDocument)?.click();
    this.manual = !this.manual;
    this.clearKeys();
    this.render();
  }

  private publish(): void {
    const doc = this.button.ownerDocument;
    if (this.manual) focus.set(doc, this.ship);
    else if (focus.get(doc) === this.ship) focus.delete(doc);
    const held = (code: string) => Number(this.keys.has(code));
    setManualFlightInput(
      this.ship,
      this.manual
        ? {
            forward: held('KeyW') - held('KeyS'),
            turn: held('KeyD') - held('KeyA'),
            lateral: held('KeyE') - held('KeyQ'),
            brake: this.keys.has('KeyB'),
            boost: this.keys.has('ShiftLeft') || this.keys.has('ShiftRight'),
          }
        : null
    );
  }

  private clearKeys(): void {
    this.keys.clear();
    this.publish();
  }

  private keyDown(event: KeyboardEvent): void {
    if (!this.button.isConnected || this.button.getClientRects().length === 0) return;
    if (editable(event.target) || event.ctrlKey || event.altKey || event.metaKey) return;
    if (modalOpen(this.button.ownerDocument)) {
      this.clearKeys();
      return;
    }
    if (event.code === 'KeyP') {
      event.preventDefault();
      event.stopImmediatePropagation();
      if (!event.repeat) this.toggle();
      return;
    }
    if (!this.manual || !FLIGHT_KEYS.has(event.code)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    this.keys.add(event.code);
    this.publish();
  }

  private keyUp(event: KeyboardEvent): void {
    if (!this.keys.delete(event.code)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    this.publish();
  }

  private bind(doc: Document): void {
    const options = { capture: true, signal: this.listeners.signal };
    doc.addEventListener('keydown', (event) => this.keyDown(event), options);
    doc.addEventListener('keyup', (event) => this.keyUp(event), options);
    doc.addEventListener(
      'focusin',
      (event) => {
        if (editable(event.target)) this.clearKeys();
      },
      options
    );
    doc.addEventListener('visibilitychange', () => this.clearKeys(), options);
    doc.defaultView?.addEventListener('blur', () => this.clearKeys(), options);
    doc.defaultView?.addEventListener(
      'sojourn:simulation-pause-change',
      () => this.clearKeys(),
      options
    );
  }

  dispose(): void {
    this.listeners.abort();
    const doc = this.button.ownerDocument;
    if (focus.get(doc) === this.ship) focus.delete(doc);
    setManualFlightInput(this.ship, null);
    this.button.remove();
  }
}

const controls = new WeakMap<HTMLElement, AutopilotControl>();

export function syncAutopilotControl(root: HTMLElement, ship: PhysicalShipState | undefined): void {
  let control = controls.get(root);
  if (control && (!ship || !control.button.isConnected)) {
    control.dispose();
    controls.delete(root);
    control = undefined;
  }
  // Headless campaign simulations intentionally have no browser document.
  if (!ship || !root.ownerDocument) return;
  if (control) control.update(ship);
  else controls.set(root, new AutopilotControl(root, ship));
}
